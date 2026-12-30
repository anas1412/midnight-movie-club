import { Vector3 } from 'three';
import type { Player } from '../player/controller';
import type { Action } from '../core/bindings';
import { CASHIER } from '../world/games';
import { DESK } from '../world/props/cashier';
import type { Engraving } from '../world/props/signs';
import { isSeen } from './cointable';
import { DeskView, type Page } from './deskview';
import type { Game, GameHouse } from './game';
import { Gestures } from './gestures';

export const BEFORE_DESK = { x: CASHIER.x + DESK.d + 0.44, z: CASHIER.z };
const BOOK = { x: CASHIER.x + DESK.grille + 0.137 }, AGAIN = 20, RETRY = 4;

export interface Account { coins: number; may: number; grown: boolean }
export type Standing = 'closed' | 'sign' | 'asking' | 'away' | Account;

export function tellAccount(at: Standing, name: string, key: (a: Action) => string): [Page, Page] {
  const earns: Page = { head: 'What the house pays', big: '1 a minute', lines: ['while your door is open to everyone,', '180 a day at most.', 'Nothing behind a private door.'] };
  if (at === 'closed') return [{ head: 'Your account', big: '', lines: ['Ask at the window.'] }, earns];
  if (at === 'sign') return [{ head: 'Your account', big: 'No name yet', lines: ['Sign in at the front door,', 'where you choose your name,', 'and the house opens a page for you.'] }, earns];
  if (at === 'asking') return [{ head: 'Your account', big: '...', lines: ['The cashier looks it up.'] }, earns];
  if (at === 'away') return [{ head: 'Your account', big: 'One moment', lines: ['The cashier has stepped out.', 'Your coins are safe.'] }, earns];
  const { coins, may, grown } = at;
  return [
    { head: name, big: `${coins} ${coins === 1 ? 'coin' : 'coins'}`, lines: ['One for each minute in company,', '180 a day at most.', 'The shop under the stairs takes them too.'] },
    !grown ? { head: 'At the tables', big: 'Are you 18?', lines: ['Coins are for adults only.', `${key('interact')} says yes, I am 18 or older.`, 'You are asked only once.'] }
      : may < 10 ? { head: 'At the tables', big: coins < 10 ? 'Too few to bet' : 'Enough today', lines: coins < 10 ? ['A bet takes ten coins.', 'The free chips are for everybody.'] : ['You have lost 200 coins.', 'Come back after midnight,', 'Greenwich time.'] }
      : { head: 'At the tables', big: `Up to ${may}`, lines: ['is what they take from you today.', `Sit down alone and press ${key('subtitles')}`, 'to play for coins.'] },
  ];
}

export class Desk implements Game {
  readonly view: DeskView;
  readonly zoom = 1.12;
  readonly facing = -Math.PI / 2;
  private standing = false;
  private at: Standing = 'closed';
  private turn = 0;
  private wait = 0;
  private gestures = new Gestures(() => [1, -1].map((s) => new Vector3(CASHIER.x + DESK.d + 0.015, DESK.top, CASHIER.z + s * 0.31)) as [Vector3, Vector3]);

  constructor(private h: GameHouse) {
    this.view = new DeskView(h.mats);
    this.say();
  }

  get playing(): boolean { return this.standing; }
  get still(): boolean { return this.standing; }
  stand(): void { this.standing = true; this.h.me().stepTo({ ...BEFORE_DESK, yaw: this.facing }); }
  sit(): void { this.at = this.h.bank.signedIn ? 'asking' : 'sign'; this.say(); if (this.h.bank.signedIn) void this.ask('look'); }
  leave(): void { this.standing = false; this.turn++; this.at = 'closed'; this.say(); }
  takeOver(): void {}
  arrived(): void {}
  asked(): void {}

  private async ask(what: 'look' | 'grown'): Promise<void> {
    const turn = ++this.turn;
    this.wait = Infinity;
    const answer = await this.h.bank.plays({ game: 'blackjack', what, at: 63, spot: 0 });
    if (turn !== this.turn) return;
    const seen = answer?.table;
    this.at = answer && isSeen(seen) ? { coins: answer.coins, may: seen.may, grown: seen.grown } : 'away';
    this.wait = this.at === 'away' ? RETRY : AGAIN;
    if (answer && this.at !== 'away') this.h.bank.counts(answer.coins);
    this.say();
  }

  act(action: Action): boolean {
    if (action === 'back' || action === 'jump') { this.leave(); return true; }
    if (action !== 'interact') return false;
    if (this.young) { this.h.sounds.noise('bell', { x: CASHIER.x + 0.6, y: DESK.top, z: CASHIER.z }, 0.3); void this.ask('grown'); }
    return true;
  }
  private get young(): boolean { return typeof this.at === 'object' && !this.at.grown; }

  shot(from: Vector3, at: Vector3): void {
    from.set(CASHIER.x + DESK.d + 0.27, 1.6, CASHIER.z);
    at.set(BOOK.x - 0.03, DESK.top + 0.04, CASHIER.z);
  }

  private say(): void {
    const { key, players, me, nameOf } = this.h, on = this.standing;
    const yes: Engraving = { keys: [key('interact')], says: 'I am 18', lit: true }, away: Engraving = { keys: [key('back')], says: 'Step away', lit: true };
    this.view.say(tellAccount(this.at, on ? nameOf(players.indexOf(me())) : '', key), [on && this.young ? yes : null, on ? away : null]);
  }

  update(dt: number): void {
    const me: Player = this.h.me();
    if (this.standing && this.at !== 'closed' && this.h.bank.signedIn && (this.wait -= dt) <= 0) void this.ask('look');
    this.gestures.update(dt, this.standing && !me.underWay ? [me] : []);
  }
}
