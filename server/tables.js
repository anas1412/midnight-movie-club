import { DurableObject } from 'cloudflare:workers';
import { CHAIRS, Dealer, MOVES } from '../src/play/cards.ts';
import { ASKS, Croupier, PLAYERS, sideOf, staked } from '../src/play/wheel.ts';
import { HELD, LOSABLE, today } from './holds.js';

const GONE = 60_000, RETRY = 30_000;

export function shuffled() {
  const cards = Array.from({ length: 52 }, (_, i) => i), one = new Uint32Array(1);
  for (let i = 51; i > 0; i--) {
    const most = Math.floor(2 ** 32 / (i + 1)) * (i + 1);
    do crypto.getRandomValues(one); while (one[0] >= most);
    const j = one[0] % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

const GAMES = {
  blackjack: {
    seats: CHAIRS, asks: MOVES.slice(0, 6),
    make: () => new Dealer(undefined, shuffled, false),
    state: (d) => d.table,
    shown: (t) => (t.hidden ? { ...t, house: [t.house[0], t.house[0]] } : t),
    playing(t, i) { const s = t.sides[i]; return s?.bet ? { hand: t.hand, staked: s.bet, over: s.won !== null, back: s.won === null ? 0 : s.bet + s.won } : null; },
    join(d, at, doors) { return at < CHAIRS && !d.table.sides[at] && d.seat(doors.map((o, i) => o !== null || i === at)) ? at : -1; },
    drop(d, i, doors) { d.seat(doors.map((o, k) => o !== null && k !== i)); },
    move: (d, i, what) => d.move(i, what),
    giveUp: (d, i) => d.table.turn === i && d.move(i, 'stand'),
    refuse(s) { s.ready = false; },
  },
  roulette: {
    seats: PLAYERS, asks: ASKS.slice(1, 5),
    make: () => new Croupier(undefined, false),
    state: (c) => c.wheel,
    shown: (w) => w,
    playing(w, i) {
      const s = w.sides[i];
      if (w.rolling && s?.bets.length) return { hand: w.spin, staked: staked(s.bets), over: false, back: 0 };
      return !w.rolling && s && s.won !== null ? { hand: w.spin, staked: staked(s.before), over: true, back: staked(s.before) + s.won } : null;
    },
    join: (c, at) => (c.ask(at, 'join') ? sideOf(c.wheel, at) : -1),
    drop(c, i) { c.ask(c.wheel.sides[i].who, 'leave'); },
    move: (c, i, what, spot) => c.ask(c.wheel.sides[i].who, what, spot),
    giveUp: () => false,
    refuse(s) { s.ready = false; s.bets = []; s.before = []; },
  },
};
export const isGame = (game) => typeof game === 'string' && Object.hasOwn(GAMES, game);

const FUNDS = `SELECT ${HELD} AS coins, ${LOSABLE('?2')} AS losable, (SELECT COUNT(*) FROM grown WHERE door = ?1) AS grown`;
const STAKE = `INSERT INTO wagers (id, door, staked) SELECT ?3, ?1, ?4 WHERE ${HELD} >= ?4 AND ${LOSABLE('?2')} >= ?4 AND EXISTS (SELECT 1 FROM grown WHERE door = ?1) RETURNING id`;
const TALLY = 'INSERT INTO tallies (door, day, net) SELECT door, ?2, ?3 - staked FROM wagers WHERE id = ?1 ON CONFLICT (door, day) DO UPDATE SET net = net + excluded.net';
const CLEAR = 'DELETE FROM wagers WHERE id = ?1';
const GROWN = 'INSERT INTO grown (door, at) VALUES (?1, ?2) ON CONFLICT DO NOTHING';

export class Tables extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.line = Promise.resolve(); }

  play(asked) { return this.inTurn(() => this.run(asked)); }
  alarm() { return this.inTurn(async () => { if (await this.open()) { await this.catchUp(); await this.close(); } }); }

  inTurn(work) {
    const turn = this.line.then(async () => {
      try { return await work(); } catch (e) { this.at = null; await this.ctx.storage.setAlarm(Date.now() + RETRY); throw e; }
    });
    this.line = turn.catch(() => {});
    return turn;
  }

  async open(game, name) {
    const owed = await this.ctx.storage.get('owed');
    if (owed?.length) { await this.env.COINS.batch(owed.map((id) => this.env.COINS.prepare(CLEAR).bind(id))); await this.ctx.storage.delete('owed'); }
    if (!this.at) {
      const kept = await this.ctx.storage.get('table');
      if (!kept && !game) return false;
      const { seats, make } = GAMES[kept?.game ?? game], none = () => Array.from({ length: seats }, () => null);
      this.at = kept ?? { game, name: `${name}:${Date.now()}`, v: Date.now(), clock: Date.now(), doors: none(), seen: none(), due: [] };
      this.house = make();
      if (kept) this.house.load(kept.house);
    }
    this.rules = GAMES[this.at.game];
    await this.pays();
    return true;
  }

  async close() {
    const { at, rules } = this, now = Date.now(), state = rules.state(this.house);
    if (!at.doors.some((d) => d)) { this.at = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return; }
    const waits = [this.house.rest === null ? Infinity : this.house.rest * 1000, ...at.doors.map((d, i) => { const p = d && rules.playing(state, i); return p && !p.over ? at.seen[i] + GONE - now : Infinity; })], next = Math.min(...waits);
    await this.save();
    if (next < Infinity) await this.ctx.storage.setAlarm(now + Math.max(50, next)); else await this.ctx.storage.deleteAlarm();
  }
  save() { return this.ctx.storage.put({ table: { ...this.at, house: this.house.save() }, owed: [] }); }

  async pays() {
    const { at, env } = this;
    if (!at.due.length) return;
    await env.COINS.batch(at.due.flatMap(({ id, back }) => [[id, back], [`${id}:2`, 0]].flatMap(([one, won]) => [env.COINS.prepare(TALLY).bind(one, today(), won), env.COINS.prepare(CLEAR).bind(one)])));
    at.due = [];
    await this.save();
  }

  async funds(who) {
    const { results: [f] } = await this.env.COINS.prepare(FUNDS).bind(who, today()).all();
    return { coins: f.coins, may: Math.max(0, Math.min(f.coins, f.losable)), grown: f.grown > 0 };
  }

  async turn(change) {
    const { at, rules, env } = this, was = rules.state(this.house), next = rules.make().load(this.house.save());
    if (!change(next)) return next;
    const now = rules.state(next), stakes = [], ends = [];
    for (let i = 0; i < rules.seats; i++) {
      const a = rules.playing(was, i), b = rules.playing(now, i), who = at.doors[i], id = `${at.name}:${b?.hand}:${i}`, same = a?.hand === b?.hand;
      if (!b || !who) continue;
      if (!same || !a) stakes.push({ i, who, id, staked: b.staked }); else if (b.staked > a.staked) stakes.push({ i, who, id: `${id}:2`, staked: b.staked - a.staked });
      if (b.over && !(same && a?.over)) ends.push({ i, who, id, back: b.back });
    }
    if (stakes.length) {
      await this.ctx.storage.put({ owed: stakes.map((s) => s.id) });
      const short = [];
      for (const s of stakes) { const { results } = await env.COINS.prepare(STAKE).bind(s.who, today(), s.id, s.staked).all(); if (!results.length) short.push(s); }
      if (short.length) {
        await env.COINS.batch(stakes.map((s) => env.COINS.prepare(CLEAR).bind(s.id)));
        await this.ctx.storage.delete('owed');
        for (const { i, who } of short) { rules.refuse(was.sides[i]); was.sides[i].chips = (await this.funds(who)).may; }
        at.v++;
        return this.house;
      }
    }
    this.house = next; at.v++; at.due = ends.map(({ id, back }) => ({ id, back }));
    if (stakes.length || ends.length) await this.save();
    await this.pays();
    for (const { i, who } of ends) now.sides[i].chips = (await this.funds(who)).may;
    return null;
  }

  async catchUp() {
    const { at, rules } = this, now = Date.now();
    let gone = (now - at.clock) / 1000;
    at.clock = now;
    for (let same = null; !same; gone = 0) { same = await this.turn((h) => h.tick(gone)); if (same) this.house = same; }
    for (let i = 0; i < rules.seats; i++) if (at.doors[i] && now - at.seen[i] >= GONE) await this.lets(i);
  }

  async lets(i) {
    const { at, rules } = this, on = () => { const p = rules.playing(rules.state(this.house), i); return p && !p.over; };
    at.seen[i] = 0;
    if (on()) await this.turn((h) => rules.giveUp(h, i));
    if (on()) return;
    while (rules.state(this.house).sides[i]) await this.turn((h) => { rules.drop(h, i, at.doors); return true; });
    at.doors[i] = null; at.seen[i] = null;
  }

  async run({ who, game, name, what, at: place, spot }) {
    await this.open(game, name);
    const { at, rules } = this;
    await this.catchUp();
    let i = who ? at.doors.indexOf(who) : -1;
    if (what === 'grown' && who) await this.env.COINS.prepare(GROWN).bind(who, Date.now()).run();
    if (what === 'leave') { if (i >= 0) { await this.lets(i); i = at.doors.indexOf(who); } }
    else if (i >= 0) {
      at.seen[i] = Date.now();
      if (rules.asks.includes(what)) await this.turn((h) => rules.move(h, i, what, spot));
    } else if (who && (what === 'join' || what === 'grown')) {
      const { grown, may } = await this.funds(who);
      if (grown) await this.turn((h) => {
        const side = rules.join(h, place, at.doors);
        if (side < 0 || at.doors[side]) return false;
        at.doors[side] = who; at.seen[side] = Date.now(); i = side;
        rules.state(h).sides[side].chips = may;
        return true;
      });
    }
    const f = who ? await this.funds(who) : { coins: 0, may: 0, grown: false }, rest = this.house.rest, state = structuredClone(rules.shown(rules.state(this.house)));
    const answer = { coins: f.coins, table: { v: at.v, rest: rest === null ? null : Math.max(0, Math.round(rest * 1000)), mine: what === 'leave' ? -1 : i, grown: f.grown, may: f.may, state } };
    await this.close();
    return answer;
  }
}
