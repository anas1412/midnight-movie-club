import { DurableObject } from 'cloudflare:workers';
import { rulesOf } from './games/index.js';
import { CHIPS, HELD, LOSABLE, MOST_FROM_ONE, today } from './holds.js';

const GONE = 60_000, QUIET = 30_000, RETRY = 30_000, LEAST = 10;

const FUNDS = {
  coins: `SELECT ${HELD} AS coins, ${LOSABLE('?2')} AS losable, (SELECT COUNT(*) FROM grown WHERE door = ?1) AS grown`,
  chips: `SELECT ${CHIPS('?2')} AS coins, ${CHIPS('?2')} AS losable, 1 AS grown`,
};
const STAKE = {
  coins: `INSERT INTO wagers (id, door, staked) SELECT ?3, ?1, ?4 WHERE ${HELD} >= ?4 AND ${LOSABLE('?2')} >= ?4 AND EXISTS (SELECT 1 FROM grown WHERE door = ?1) RETURNING id`,
  chips: `INSERT INTO wagers (id, door, staked) SELECT ?3, ?1, ?4 WHERE ${CHIPS('?2')} >= ?4 RETURNING id`,
};
const TALLY = 'INSERT INTO tallies (door, day, net) SELECT door, ?2, ?3 - staked FROM wagers WHERE id = ?1 ON CONFLICT (door, day) DO UPDATE SET net = net + excluded.net';
const BETWEEN = 'INSERT INTO pairs (a, b, day, net) SELECT ?4, ?5, ?2, ?3 - staked FROM wagers WHERE id = ?1 ON CONFLICT (a, b, day) DO UPDATE SET net = net + excluded.net';
const WON = 'SELECT net FROM pairs WHERE a = ?1 AND b = ?2 AND day = ?3';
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

  async open(game, name, kind) {
    const owed = await this.ctx.storage.get('owed');
    if (owed?.length) { await this.env.COINS.batch(owed.map((id) => this.env.COINS.prepare(CLEAR).bind(id))); await this.ctx.storage.delete('owed'); }
    if (!this.at) {
      const kept = await this.ctx.storage.get('table');
      if (!kept && !game) return false;
      const { seats, make } = rulesOf(kept?.game ?? game), none = () => Array.from({ length: seats }, () => null);
      this.at = kept ?? { game, kind, name: `${name}:${Date.now()}`, v: Date.now(), clock: Date.now(), doors: none(), seen: none(), due: [] };
      this.house = make();
      if (kept) this.house.load(kept.house);
    }
    this.rules = rulesOf(this.at.game);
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
    await env.COINS.batch(at.due.flatMap(({ id, back, pair }) => [...(pair ? [env.COINS.prepare(BETWEEN).bind(id, today(), back, ...pair)] : []), ...[[id, back], [`${id}:2`, 0]].flatMap(([one, won]) => [env.COINS.prepare(TALLY).bind(one, today(), won), env.COINS.prepare(CLEAR).bind(one)])]));
    at.due = [];
    await this.save();
  }

  get kind() { return this.at.kind ?? 'coins'; }
  doorOf(who) { return this.kind === 'chips' ? `chips:${who}` : who; }

  async funds(who) {
    const { results: [f] } = await this.env.COINS.prepare(FUNDS[this.kind]).bind(this.doorOf(who), today()).all();
    return { coins: f.coins, may: Math.max(0, Math.min(f.coins, f.losable)), grown: f.grown > 0 };
  }
  pairOf(i) { const { doors } = this.at; return this.rules.versus && this.kind === 'coins' && doors[0] && doors[1] ? [doors[i], doors[1 - i]] : null; }
  async between(i) {
    const pair = this.pairOf(i);
    if (!pair) return Infinity;
    const { results: [won] } = await this.env.COINS.prepare(WON).bind(...pair.sort(), today()).all();
    return Math.max(0, MOST_FROM_ONE - Math.abs(won?.net ?? 0));
  }
  async mayOf(i) { return Math.min((await this.funds(this.at.doors[i])).may, await this.between(i)); }
  async fills() {
    if (!this.rules.versus) return;
    const state = this.rules.state(this.house);
    for (let i = 0; i < this.rules.seats; i++) if (state.sides[i] && this.at.doors[i] && !this.inPlay(i)) state.sides[i].chips = await this.mayOf(i);
  }
  inPlay(i) { const p = this.rules.playing(this.rules.state(this.house), i); return !!p && !p.over; }

  async turn(change) {
    const { at, rules, env } = this, was = rules.state(this.house), next = rules.make().load(this.house.save());
    if (!change(next)) return next;
    const now = rules.state(next), stakes = [], ends = [];
    for (let i = 0; i < rules.seats; i++) {
      const a = rules.playing(was, i), b = rules.playing(now, i), who = at.doors[i], id = `${at.name}:${b?.hand}:${i}`, same = a?.hand === b?.hand;
      if (!b || !who) continue;
      if (!same || !a) stakes.push({ i, who, id, staked: b.staked }); else if (b.staked > a.staked) stakes.push({ i, who, id: `${id}:2`, staked: b.staked - a.staked });
      if (b.over && !(same && a?.over)) { const pair = this.pairOf(i); ends.push({ i, id, back: b.back, pair: pair && pair[0] < pair[1] ? pair : null }); }
    }
    if (stakes.length) {
      await this.ctx.storage.put({ owed: stakes.map((s) => s.id) });
      const left = await this.between(0), short = stakes.filter((s) => s.staked > left);
      if (!short.length) for (const s of stakes) { const { results } = await env.COINS.prepare(STAKE[this.kind]).bind(this.doorOf(s.who), today(), s.id, s.staked).all(); if (!results.length) short.push(s); }
      if (short.length) {
        await env.COINS.batch(stakes.map((s) => env.COINS.prepare(CLEAR).bind(s.id)));
        await this.ctx.storage.delete('owed');
        for (const { i } of short) { rules.refuse(was.sides[i]); was.sides[i].chips = await this.mayOf(i); }
        at.v++;
        return this.house;
      }
    }
    this.house = next; at.v++; at.due = ends.map(({ id, back, pair }) => ({ id, back, pair }));
    if (stakes.length || ends.length) await this.save();
    await this.pays();
    for (const { i } of ends) now.sides[i].chips = await this.mayOf(i);
    return null;
  }

  async catchUp() {
    const { at, rules } = this, now = Date.now();
    let gone = (now - at.clock) / 1000;
    at.clock = now;
    for (let same = null; !same; gone = 0) { same = await this.turn((h) => h.tick(gone)); if (same) this.house = same; }
    const both = !!rules.versus && now - Math.max(...at.seen) >= QUIET;
    for (let i = 0; i < rules.seats; i++) if (at.doors[i] && now - at.seen[i] >= GONE) await this.lets(i, both);
  }

  async lets(i, both = false) {
    const { at, rules } = this;
    at.seen[i] = 0;
    if (this.inPlay(i)) await this.turn((h) => (both && rules.callOff ? rules.callOff(h) : rules.giveUp(h, i)));
    if (this.inPlay(i)) return;
    while (rules.state(this.house).sides[i]) await this.turn((h) => { rules.drop(h, i, at.doors); return true; });
    at.doors[i] = null; at.seen[i] = null;
    await this.fills();
  }

  async run({ who, game, kind, name, what, at: place, spot }) {
    await this.open(game, name, kind);
    const { at, rules } = this;
    await this.catchUp();
    let i = who ? at.doors.indexOf(who) : -1;
    if (what === 'grown' && who && this.kind === 'coins') await this.env.COINS.prepare(GROWN).bind(who, Date.now()).run();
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
      if (i >= 0) await this.fills();
    }
    const f = who ? await this.funds(who) : { coins: 0, may: 0, grown: false }, left = i >= 0 ? await this.between(i) : Infinity, rest = this.house.rest, state = structuredClone(rules.shown(rules.state(this.house), what === 'leave' ? -1 : i));
    const answer = { coins: f.coins, table: { v: at.v, rest: rest === null ? null : Math.max(0, Math.round(rest * 1000)), mine: what === 'leave' ? -1 : i, grown: f.grown, may: Math.min(f.may, left), pair: left < LEAST, state } };
    await this.close();
    return answer;
  }
}
