import { Pace } from '../../server/pace.js';
import type { Dealt, Table } from '../play/cards';
import type { Match } from '../play/legs';
import type { Match as ChessMatch } from '../play/chessmatch';
import type { Wheel } from '../play/wheel';
import type { Slots } from '../play/reels';
import type { Dish, Spread } from '../play/spread';
import type { DataConnection, MediaConnection, Peer } from 'peerjs';
import { brokers, type Broker } from './broker';
import { tellDirectory } from './directory';
import { loadPeer } from './peer-loader';
import { hasRelay, iceServers } from './relay';
import { Rejoin, type Outcome, type Step } from './rejoin';
import { Studio, type StudioLike } from './studio';
import { localTime, RoomClock } from './clock';
import { forgetPass, roomPass } from './room-pass';
import { cleanAbout, cleanName, isMessage, MOST_KEPT_OUT, newKey, pickFree, PROTOCOL, roomCode, successors, validMark, type Ask, type Clip, type GuestState, type KeptOut, type Message, type Reel } from './protocol';

export const TOO_MANY = 'Too many tries from your network. Wait a minute, then try again.';
export const STRANGER = 'The house does not know you yet. Sign in at the front door again, then try once more.';
export const PUT_OUT = 'The host has removed you from this room';
export const STALE = 'That invite no longer works. Ask the host for the new one';
const MISMATCH = 'This room is running a different version of the game. Everyone should refresh the page, the host first.';

export const inviteLink = (code: string): string => `${location.origin}${location.pathname}?room=${code}`;

const NOBODY = 'Guest';
const PREFIX = 'midnight-movie-club-';
const SILENCE = 10000, DROPPED = 6000;
const WATCH = 2000;
const RETURN = [15000, 45000, 120000];
const GRACE = 12000;
const KNOCK = 12000;
const OPEN_LIMIT = 8000;
const CODE_TRIES = 3;
const EXPECT = 10000, EXPECT_LONGER = 30000;
const QUIET = 8000, CUT_OFF = 4000, MOURNING = 4000, HEED = 500, DOUBT = 3000, LISTENING = 1000, FRESH = 3000;
const SPARE_LIMIT = 10000, SPARE_RETRY = 2000, SPARE_REST = 60000, MUTE = 1500, HAND_LIMIT = 4000, HAND_LOOK = 50, PART = 1000;
const NAME_RETRY = [200, 400, 800, 1500], ASK_HOLDER = 4;
const GOODBYE = 250;
const SHOWN_OUT = 500, OLD_DOORS = 3;
const FAILED = 'failed';
const LIST_AGAIN = 30000, LIST_RETRY = 10000;
const TEN_SECONDS = 10000, CHATS = 10, CHATS_HEARD = 15, MESSAGES = 600;

const refusal = (e: { type: string; message?: string }): 'limited' | 'stranger' | null => (e.type !== 'server-error' ? null : e.message === 'Too many tries' ? 'limited' : e.message === 'Sign in first' ? 'stranger' : null);

const markOf = (conn: DataConnection): string | null => { const mark = (conn.metadata as { mark?: unknown } | undefined)?.mark; return validMark(mark) ? mark : null; };

type Said<T extends Message['t']> = Extract<Message, { t: T }>;
const isCut = (conn: DataConnection | undefined): boolean => ['disconnected', 'failed', 'closed'].includes(conn?.peerConnection?.iceConnectionState ?? '');

interface Mourning { since: number; sure: boolean; handed: boolean; asking: number; turn: number }
interface Answer { peer: Peer; conn: DataConnection; broker: Broker; first: unknown }

export interface SessionEvents {
  door(taken: number[], refused: boolean): void;
  assigned(i: number): void;
  roster(guests: number[]): void;
  state(s: GuestState): void;
  screen(stream: MediaStream | null): void;
  voice(i: number, stream: MediaStream | null): void;
  show(on: boolean): void;
  channel(i: number): void;
  swapped(from: number, to: number): void;
  chat(by: number, text: string): void;
  notes(by: number, n: [number, number, number][]): void;
  dealt(dealt: Dealt): void;
  table(table: Table): void;
  bet(by: number, what: number, spot: number): void;
  wheel(wheel: Wheel): void;
  dart(by: number, what: number, x: number, y: number): void;
  darts(match: Match): void;
  chessmove(by: number, what: number, spot: number): void;
  chess(match: ChessMatch): void;
  pull(by: number, nth: number, what: number, spot: number): void;
  slots(nth: number, slots: Slots): void;
  lay(by: number, dish: Dish): void;
  lift(by: number, id: number): void;
  spread(spread: Spread): void;
  feed(by: number): void;
  fed(by: number): void;
  unshare(by: 'host' | 'somebody else'): void;
  changed(): void;
  opened(on: boolean): void;
  moved(from: string, to: string): void;
  listed(): void;
  unlisted(): void;
  arrived(i: number): void;
  reel(reel: Reel | null, next: Clip[]): void;
  ask(by: number, ask: Ask): void;
  cue(by: number, mark: number, ok: boolean): void;
  ownTime(ahead: number): void;
  note(text: string): void;
  closed(reason: string): void;
}

export class Session {
  code = '';
  room = '';
  isHost = false;
  me = -1;
  hostIndex = -1;
  locked = false;
  isPublic = false;
  about = '';
  keptOut: readonly KeptOut[] = [];
  readonly clock = new RoomClock();
  private showing = false;
  private tuned = 0;
  private peer: Peer | null = null;
  private self: Peer | null = null;
  private named = false;
  private broker: Broker | null = null;
  private askedIn = 0;
  private askedOf: DataConnection | null = null;
  private spares = new Map<DataConnection, string>();
  private signs = new Map<DataConnection, number>();
  private tries = new Map<string, { at: number; n: number }>();
  private left = new Set<string>();
  private dropped = new Set<string>();
  private reports = new Map<DataConnection, { said: Said<'follow'>; at: number }>();
  private mourning: Mourning | null = null;
  private ready = 0;
  private giving = false;
  private links = new Map<number, DataConnection>();
  private atDoor = new Set<DataConnection>();
  private heard = new Map<number, number>();
  private everyone = new Set<number>();
  private expected = new Set<number>();
  private calls: MediaConnection[] = [];
  private ids = new Map<number, string>();
  private names = new Map<number, string>();
  private myName = NOBODY;
  private keys = new Map<number, string>();
  private marks = new Map<number, string>();
  private readonly key = newKey();
  private known = new Set<string>();
  private oldDoors: Peer[] = [];
  private shutDoors: Peer[] = [];
  private moving = false;
  private once = new Set<string>();
  private voices = new Map<number, MediaConnection>();
  private mouth: MediaStream | null = null;
  private stream: MediaStream | null = null;
  private sharer = -1;
  private carried: MediaStream | null = null;
  private film = -1;
  private fromStudio = false;
  private sentTo = new Map<string, MediaConnection>();
  private den = '';
  private lost = 0;
  private entering = '';
  private media = new Map<number, string>();
  private met = new Map<number, number>();
  private playing = new Map<number, MediaStream>();
  private asked = false;
  private line: number[] = [];
  private returning = false;
  private plan: Rejoin | null = null;
  private epoch = 0;
  private pass = '';
  private listedAs = '';
  private listDue = 0;
  private listing = false;
  private listings = 0;
  private unlistedSaid = false;
  private onList = false;
  private readonly said = new Pace(CHATS, TEN_SECONDS);
  private readonly chats = new Pace(CHATS_HEARD, TEN_SECONDS);
  private readonly messages = new Pace(MESSAGES, TEN_SECONDS);
  private timer = 0;

  constructor(private castSize: number, private on: SessionEvents, private load: () => Promise<typeof Peer> = loadPeer, private studio: StudioLike = new Studio()) {
    studio.onChange = () => this.tune();
    studio.onGone = () => {
      if (this.me < 0) return;
      this.tellMedia('');
      const den = this.den, wait = RETURN[this.lost++];
      if (wait) window.setTimeout(() => { if (den === this.den && this.me >= 0 && !this.studio.id) this.enterStudio(); }, wait);
    };
    addEventListener('pagehide', () => this.close());
    setInterval(() => this.watch(), WATCH);
    setInterval(() => this.heed(), HEED);
    addEventListener('online', () => this.watch());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.watch(); });
    document.addEventListener('resume', () => this.watch());
  }

  callMe(name: string): void {
    this.myName = cleanName(name) || NOBODY;
  }

  nameOf(i: number): string {
    return i === this.me ? this.myName : this.names.get(i) ?? NOBODY;
  }

  private get here(): number[] { return [...new Set([...this.everyone, ...this.expected])]; }

  get online(): boolean {
    return this.peer !== null || this.returning;
  }

  get mayShare(): boolean {
    return !this.online || this.isHost || !this.locked;
  }

  get brokerName(): string {
    return this.broker?.name ?? '';
  }

  async host(me: number, open = false): Promise<string> {
    this.me = me; this.isPublic = open; this.about = ''; this.keptOut = [];
    this.den = newKey();
    const epoch = ++this.epoch;
    let why: unknown = 'held';
    for (let k = 0; k < CODE_TRIES && why === 'held'; k++) {
      this.code = roomCode();
      try {
        this.room = this.code;
        await this.claim(epoch);
        return this.code;
      } catch (e) {
        why = e;
      }
    }
    if (epoch === this.epoch) this.close();
    throw new Error(why === 'limited' ? TOO_MANY : why === 'stranger' ? STRANGER : why === 'unreachable' ? 'Could not reach the connection server' : why === 'held' ? 'Could not find a free room code' : 'Cancelled');
  }

  join(code: string): void {
    this.isHost = false; this.isPublic = false; this.about = ''; this.keptOut = []; this.code = code; this.returning = false; this.plan = null;
    const epoch = ++this.epoch;
    void brokers(null).then((list) => this.knock(epoch, list)).then(
      (answer) => this.enter(epoch, answer),
      (why: unknown) => {
        if (epoch !== this.epoch) return;
        this.fail(why === 'limited' ? TOO_MANY : why === 'stranger' ? STRANGER : why === 'no-room' ? `There is no room ${code}`
          : why === 'no-answer' ? `Nobody answered at room ${code}. It may have closed, or ${hasRelay() ? 'a network is blocking the connection' : 'your network and the host\'s cannot reach each other directly'}.`
          : 'Could not reach the connection server. Check the network and try again.');
      },
    );
  }

  pick(i: number): void {
    this.asked = true;
    this.send({ t: 'pick', v: PROTOCOL, i, k: this.key, name: this.myName });
    const epoch = this.epoch;
    window.setTimeout(() => { if (epoch === this.epoch && this.asked) { if (this.returning) this.hostLost(); else this.fail(MISMATCH); } }, 8000);
  }

  setShow(on: boolean): void {
    if (!this.isHost || this.showing === on) return;
    this.showing = on;
    this.send({ t: 'show', on });
  }

  setChannel(i: number): void {
    this.tuned = i;
    if (this.online) this.send({ t: 'channel', i });
  }

  tellReel(reel: Reel | null, next: Clip[], to?: number): void {
    if (!this.isHost) return;
    const m = { t: 'reel', reel, next, h: this.clock.now() } satisfies Message;
    if (to === undefined) this.send(m); else void this.links.get(to)?.send(m);
  }

  askHost(ask: Ask): void {
    if (!this.isHost && this.me >= 0) this.send({ t: 'ask', ask });
  }

  tellCue(mark: number, ok: boolean): void {
    if (!this.isHost && this.me >= 0) this.send({ t: 'cue', mark, ok });
  }

  endShare(): void {
    if (this.isHost && this.sharer >= 0 && this.sharer !== this.me) this.shareEnded(this.sharer);
  }

  private askTime(): void {
    if (!this.isHost && this.me >= 0 && !this.returning) this.send({ t: 'ping', c: localTime() });
  }

  setLock(locked: boolean): void {
    if (!this.isHost || this.locked === locked) return;
    this.locked = locked;
    this.send({ t: 'lock', on: locked });
    if (locked && this.sharer >= 0 && this.sharer !== this.me) this.shareEnded(this.sharer);
    this.on.changed();
  }

  quit(): void {
    if (!this.online) return;
    const hosting = this.isHost;
    if (hosting) this.send({ t: 'over' });
    this.fail(hosting ? 'Your room is closed' : `You left room ${this.code}`);
  }

  setPublic(on: boolean): void {
    if (!this.isHost || this.isPublic === on) return;
    this.isPublic = on; this.unlistedSaid = false; this.listDue = 0;
    this.send({ t: 'open', on, about: this.about });
    this.on.changed();
    this.keepListed();
  }

  async newCode(): Promise<boolean> {
    const { peer: old, broker, epoch, code: from, pass } = this;
    if (!this.isHost || !this.named || !old || !broker || this.moving) return false;
    this.moving = true;
    try {
      for (let k = 0; k < CODE_TRIES; k++) {
        const code = roomCode();
        let peer: Peer;
        try { peer = await this.start(epoch, broker, PREFIX + code); } catch (why) { if (why === 'held') continue; return false; }
        if (epoch !== this.epoch || !this.isHost) { peer.destroy(); return false; }
        this.peer = peer; this.code = code;
        this.oldDoors.push(old);
        if (this.oldDoors.length > OLD_DOORS) this.shutDoor(this.oldDoors[0]);
        if (this.self === old) { this.self = peer; this.ids.set(this.me, peer.id); }
        this.send({ t: 'moved', code });
        for (const conn of this.atDoor) if (conn.open) void conn.send({ t: 'moved', code } satisfies Message);
        if (this.onList || this.listing) void tellDirectory(broker, { code: from, token: pass, open: false, host: this.myName, guests: this.everyone.size, showing: false, about: '', v: PROTOCOL }).then((ok) => { if (!ok && epoch === this.epoch) this.shutDoor(old); });
        this.listing = false; this.listedAs = ''; this.listDue = 0; this.onList = false; this.listings++;
        this.on.changed();
        this.keepListed();
        return true;
      }
      return false;
    } finally { this.moving = false; }
  }

  private shutDoor(door: Peer): void {
    if (!this.oldDoors.includes(door)) return;
    this.oldDoors = this.oldDoors.filter((d) => d !== door);
    this.shutDoors.push(door);
    door.disconnect();
  }

  private closeDoors(): Peer[] {
    const doors = [...this.oldDoors, ...this.shutDoors];
    this.oldDoors = []; this.shutDoors = []; this.known.clear(); this.once.clear();
    return doors;
  }

  setAbout(text: string): void {
    const about = cleanAbout(text);
    if (!this.isHost || this.about === about) return;
    this.about = about; this.listDue = 0;
    this.send({ t: 'open', on: this.isPublic, about });
    this.on.changed();
    this.keepListed();
  }

  remove(i: number): boolean {
    const conn = this.links.get(i), k = this.keys.get(i);
    if (!this.isHost || i === this.me || !conn || !k) return false;
    this.known.delete(k);
    this.keepOut([...this.keptOut.filter((o) => o.k !== k), { k, name: this.nameOf(i), mark: this.marks.get(i) ?? '' }].slice(-MOST_KEPT_OUT));
    this.turnAway(conn);
    this.dismiss(i);
    return true;
  }

  letIn(k: string): void {
    if (this.isHost) this.keepOut(this.keptOut.filter((o) => o.k !== k));
  }

  private keepOut(out: readonly KeptOut[]): void {
    this.keptOut = out;
    this.send({ t: 'keepout', out: [...out] });
  }

  private unwelcome(mark: string | null, k = ''): boolean {
    return this.keptOut.some((o) => o.k === k || (o.mark !== '' && (o.mark === mark || mark === '')));
  }

  private turnAway(conn: DataConnection): void {
    void conn.send({ t: 'out' } satisfies Message);
    window.setTimeout(() => conn.close(), SHOWN_OUT);
  }

  private keepListed(): void {
    if (!this.isHost || !this.named || !this.broker || this.listing) return;
    const now = Date.now(), line = this.isPublic ? `${this.everyone.size} ${this.showing} ${this.myName} ${this.about}` : '';
    if (line === this.listedAs ? !line || now < this.listDue : this.listedAs === FAILED && now < this.listDue) return;
    const { epoch, listings } = this, open = this.isPublic;
    this.listing = true; this.listedAs = line; this.listDue = now + LIST_AGAIN;
    void tellDirectory(this.broker, { code: this.code, token: this.pass, open, host: this.myName, guests: this.everyone.size, showing: this.showing, about: open ? this.about : '', v: PROTOCOL }).then((ok) => {
      if (epoch !== this.epoch || listings !== this.listings) return;
      this.listing = false;
      if (ok) {
        this.unlistedSaid = false;
        if (this.onList !== open) { this.onList = open; this.on.listed(); }
      } else {
        this.listedAs = FAILED; this.listDue = Date.now() + LIST_RETRY;
        if (this.isPublic && !this.unlistedSaid) { this.unlistedSaid = true; this.on.unlisted(); }
      }
      this.keepListed();
    });
  }

  private fail(reason: string): void {
    this.close();
    this.on.note('');
    this.on.closed(reason);
  }

  close(): void {
    if (!this.isHost) this.on.ownTime(this.clock.reset());
    const open = this.me < 0 ? [] : [...this.links.values(), ...this.spares.keys()].filter((c) => c.open), told = open.length > 0;
    for (const conn of open) void conn.send({ t: 'leave', i: this.me } satisfies Message);
    this.epoch++;
    clearTimeout(this.timer);
    this.endCalls();
    this.endVoices();
    this.studio.leave(); this.den = this.entering = ''; this.lost = 0;
    this.ids.clear(); this.keys.clear(); this.marks.clear(); this.names.clear(); this.media.clear(); this.met.clear();
    const peers = [this.peer, this.self, ...this.closeDoors()], gone = (): void => { for (const p of peers) p?.destroy(); };
    this.links.clear(); this.atDoor.clear(); this.forgetSpares();
    if (told) { if (this.named) this.peer?.disconnect(); window.setTimeout(gone, GOODBYE); } else gone();
    this.peer = this.self = null; this.broker = null; this.named = false;
    this.heard.clear(); this.everyone.clear(); this.expected.clear();
    if (this.stream && this.sharer !== this.me) this.on.screen(null);
    this.stream = null; this.sharer = -1; this.film = -1; this.fromStudio = false;
    this.isHost = false; this.me = -1; this.hostIndex = -1; this.locked = false; this.isPublic = false; this.about = ''; this.keptOut = [];
    this.asked = false; this.returning = false; this.plan = null; this.line = []; this.carried = null;
  }

  sendState(s: GuestState): void {
    this.send({ t: 'state', s });
  }

  setVoice(stream: MediaStream): void {
    this.mouth = stream;
    const track = stream.getAudioTracks()[0];
    if (track) this.studio.sendVoice(track);
    this.linkVoices();
  }

  swapVoice(track: MediaStreamTrack): void {
    this.studio.sendVoice(track);
    for (const call of this.voices.values()) void call.peerConnection?.getSenders().find((x) => x.track?.kind === 'audio')?.replaceTrack(track);
  }

  private linkVoices(): void {
    if (!this.self || !this.mouth || this.me < 0) return;
    for (const [i, call] of this.voices) if (!this.ids.has(i) || (this.ids.get(i) !== call.peer && !this.once.has(call.peer)) || this.way(this.me, i) === 'studio') { call.close(); this.voices.delete(i); this.on.voice(i, null); }
    for (const [i, id] of this.ids) {
      if (i <= this.me || this.voices.has(i) || this.way(this.me, i) !== 'direct') continue;
      const call = this.self.call(id, this.mouth, { metadata: { kind: 'voice', from: this.me } });
      if (call) this.hear(i, call);
    }
  }

  private hear(i: number, call: MediaConnection): void {
    this.voices.set(i, call);
    call.on('stream', (stream) => { if (this.voices.get(i) === call) this.on.voice(i, stream); });
    call.on('close', () => { if (this.voices.get(i) === call) { this.voices.delete(i); this.on.voice(i, null); } });
  }

  private way(a: number, b: number): 'studio' | 'direct' | 'wait' {
    const x = this.media.get(a), y = this.media.get(b);
    if (x && y) return 'studio';
    if (x === '' || y === '') return 'direct';
    const now = Date.now(), since = Math.max(this.met.get(a) ?? now, this.met.get(b) ?? now);
    return now - since < GRACE ? 'wait' : 'direct';
  }

  private enterStudio(): void {
    const den = this.den;
    if (this.studio.id) { this.tellMedia(this.studio.id); return; }
    if (this.entering === den) return;
    this.entering = den;
    void this.studio.enter(den).then((ok) => {
      if (this.entering !== den) return;
      this.entering = '';
      if (den !== this.den || this.me < 0) return;
      if (ok && this.sharer === this.me) this.studio.sendFilm(this.stream);
      this.tellMedia(ok ? this.studio.id : '');
    });
  }

  private tellMedia(id: string): void {
    this.media.set(this.me, id);
    this.send({ t: 'media', by: this.me, id });
    this.tune();
  }

  private tune(): void {
    if (this.me < 0) return;
    const now = Date.now();
    const here = this.here;
    for (const i of here) if (!this.met.has(i)) this.met.set(i, now);
    for (const i of [...this.met.keys()]) if (!here.includes(i)) this.met.delete(i);
    const near = here.filter((i) => i !== this.me && this.way(this.me, i) === 'studio'), by = this.isHost ? this.sharer : this.film;
    this.studio.want(near.map((i) => this.media.get(i)!), near.includes(by) ? this.media.get(by)! : null);
    const heard = (i: number): MediaStream | null => (i !== this.me && here.includes(i) && this.way(this.me, i) === 'studio' ? this.studio.voice(this.media.get(i)!) : null);
    for (const [i, s] of this.playing) if (heard(i) !== s) { this.playing.delete(i); this.on.voice(i, null); }
    this.linkVoices();
    for (const i of here) {
      const s = heard(i);
      if (s && !this.playing.has(i)) { this.playing.set(i, s); this.on.voice(i, s); }
    }
    this.watchFilm();
    this.sendFilm();
    this.keepSpares();
  }

  private watchFilm(): void {
    const by = this.isHost ? this.sharer : this.film;
    if (by === this.me) return;
    const s = by >= 0 && this.way(this.me, by) === 'studio' ? this.studio.film(this.media.get(by)!) : null;
    if (s ? s === this.stream : !this.fromStudio) return;
    this.stream = s; this.fromStudio = s !== null;
    this.closeSent();
    this.on.screen(s);
  }

  private sendFilm(): void {
    if (!this.self || !this.stream || this.mourning) return;
    const to = (this.isHost ? [...this.links.keys()].filter((i) => i !== this.sharer) : this.sharer === this.me ? [this.hostIndex] : []).flatMap((i): [number, string][] => { const id = this.ids.get(i); return id ? [[i, id]] : []; });
    for (const [i, id] of to) {
      const way = this.way(this.sharer, i), open = this.sentTo.get(id);
      if (way === 'direct' && !open) { const call = this.self.call(id, this.stream); if (call) this.sentTo.set(id, call); }
      else if (way === 'studio' && open) { open.close(); this.sentTo.delete(id); }
    }
    for (const [id, call] of this.sentTo) if (!to.some(([, x]) => x === id)) { call.close(); this.sentTo.delete(id); }
  }

  private closeSent(): void {
    for (const call of this.sentTo.values()) call.close();
    this.sentTo.clear();
  }

  private endVoices(): void {
    for (const i of this.playing.keys()) this.on.voice(i, null);
    this.playing.clear();
    this.endCalled();
  }
  private endCalled(): void {
    for (const [i, call] of this.voices) { call.close(); this.on.voice(i, null); }
    this.voices.clear();
  }

  say(text: string): boolean {
    if (this.me < 0) return true;
    if (!this.said.takes('me')) return false;
    this.send({ t: 'chat', by: this.me, text });
    return true;
  }

  playNotes(n: [number, number, number][]): void {
    if (this.me >= 0) this.send({ t: 'notes', by: this.me, n });
  }

  tellDealt(dealt: Dealt): void { if (this.me >= 0) this.send({ t: 'dealt', dealt }); }

  showTable(table: Table, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'table', table }); else void this.links.get(to)?.send({ t: 'table', table } satisfies Message);
  }

  askBet(what: number, spot: number): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'bet', what, spot }); }
  showWheel(wheel: Wheel, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'wheel', wheel }); else void this.links.get(to)?.send({ t: 'wheel', wheel } satisfies Message);
  }

  askDarts(what: number, x: number, y: number): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'dart', what, x, y }); }
  showDarts(match: Match, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'darts', match }); else void this.links.get(to)?.send({ t: 'darts', match } satisfies Message);
  }

  askChess(what: number, spot: number): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'chessmove', what, spot }); }
  showChess(match: ChessMatch, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'chess', match }); else void this.links.get(to)?.send({ t: 'chess', match } satisfies Message);
  }
  askPull(nth: number, what: number, spot: number): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'pull', nth, what, spot }); }
  showSlots(nth: number, slots: Slots, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'slots', nth, slots }); else void this.links.get(to)?.send({ t: 'slots', nth, slots } satisfies Message);
  }

  askLay({ what, which, left }: Dish): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'lay', dish: { what, which, left } }); }
  askLift(id: number): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'lift', id }); }

  showSpread(spread: Spread, to?: number): void {
    if (!this.isHost) return;
    if (to === undefined) this.send({ t: 'spread', spread }); else void this.links.get(to)?.send({ t: 'spread', spread } satisfies Message);
  }

  askFeed(): void { if (this.me >= 0 && !this.isHost) this.send({ t: 'feed' }); }
  showFed(by: number): void { if (this.isHost) this.send({ t: 'fed', by }); }

  startShare(stream: MediaStream): void {
    if (this.returning) { this.carried = stream; return; }
    if (!this.peer || !this.mayShare) return;
    this.endCalls();
    this.stream = stream; this.sharer = this.me; this.film = this.me; this.fromStudio = false;
    this.send({ t: 'share', on: true, by: this.me });
    this.studio.sendFilm(stream);
    this.sendFilm();
  }

  stopShare(): void {
    if (this.carried) { this.carried = null; this.studio.sendFilm(null); return; }
    if (!this.peer || this.sharer !== this.me) return;
    this.send({ t: 'share', on: false, by: this.me });
    this.endCalls();
    this.studio.sendFilm(null);
    this.stream = null; this.sharer = -1; this.film = -1;
  }

  private shareAgain(): void {
    const { carried } = this;
    if (!carried) return;
    this.carried = null;
    const other = !this.isHost && this.film >= 0 && this.film !== this.me;
    if (this.mayShare && !other) { this.startShare(carried); return; }
    this.studio.sendFilm(null);
    this.on.unshare(other ? 'somebody else' : 'host');
  }

  private start(epoch: number, b: Broker, id: string | null): Promise<Peer> {
    return Promise.all([iceServers(), this.load(), b.name === 'own' ? roomPass() : null]).then(([servers, Peer, pass]) => new Promise<Peer>((resolve, reject) => {
      if (epoch !== this.epoch) { reject('cancelled'); return; }
      const token = newKey(), options = { ...b.options, token: pass ? `${token}&pass=${pass}` : token, config: { iceServers: servers } };
      const peer = id ? new Peer(id, options) : new Peer(options);
      let opened = false;
      const limit = window.setTimeout(() => { if (!opened) { peer.destroy(); reject('unreachable'); } }, OPEN_LIMIT);
      peer.on('open', () => { opened = true; clearTimeout(limit); if (id && epoch === this.epoch) this.pass = token; resolve(peer); });
      peer.on('error', (e) => {
        if (refusal(e) === 'stranger') forgetPass();
        if (!opened) { clearTimeout(limit); peer.destroy(); reject(e.type === 'unavailable-id' ? 'held' : refusal(e) ?? 'unreachable'); return; }
        if (e.type === 'unavailable-id' && peer === this.peer && this.isHost) this.nameLost();
      });
      peer.on('call', (call) => { if (peer === this.peer || peer === this.self || this.oldDoors.includes(peer)) this.receive(call); else call.close(); });
      peer.on('connection', (conn) => {
        if (id && this.isHost && (peer === this.peer || this.oldDoors.includes(peer))) this.admit(conn, peer !== this.peer);
        else if (!id && peer === this.self) this.standBy(conn);
        else conn.close();
      });
    }), () => Promise.reject<Peer>('unreachable'));
  }

  private async claim(epoch: number): Promise<void> {
    const list = await brokers(this.broker);
    if (list.length === 0) throw 'unreachable';
    let why: Outcome = 'unreachable';
    for (const b of list) {
      try {
        const peer = await this.start(epoch, b, PREFIX + this.code);
        if (epoch !== this.epoch) { peer.destroy(); throw 'cancelled'; }
        this.peer = this.self = peer; this.broker = b; this.named = true;
        this.isHost = true; this.hostIndex = this.me; this.line = [];
        if (!this.returning) { this.locked = false; this.showing = false; }
        this.on.ownTime(this.returning ? 0 : this.clock.reset());
        this.everyone = new Set([this.me]);
        this.ids = new Map([[this.me, peer.id]]);
        this.keys = new Map([[this.me, this.key]]);
        this.names = new Map([...this.kept(this.names), [this.me, this.myName]]);
        this.media = this.kept(this.media); this.met.clear();
        if (!this.den) this.den = newKey();
        this.enterStudio();
        this.on.roster(this.here);
        this.on.changed();
        this.expectOthers(epoch);
        this.listing = false; this.listedAs = ''; this.listDue = 0; this.unlistedSaid = false; this.onList = false;
        this.keepListed();
        return;
      } catch (e) {
        if (e === 'cancelled') throw e;
        if (e === 'held' || e === 'limited' || e === 'stranger') throw e;
        why = 'unreachable';
      }
    }
    throw why;
  }

  private kept<T>(map: Map<number, T>): Map<number, T> {
    return new Map([...map].filter(([i]) => this.expected.has(i)));
  }

  private expectOthers(epoch: number, wait = EXPECT, who: readonly number[] | null = null): void {
    if (!this.expected.size) return;
    window.setTimeout(() => {
      const gone = [...this.expected].filter((i) => !who || who.includes(i));
      if (epoch !== this.epoch || !gone.length) return;
      for (const i of gone) {
        this.expected.delete(i);
        this.names.delete(i); this.media.delete(i); this.ids.delete(i); this.marks.delete(i);
        if (this.isHost) this.relay({ t: 'leave', i }, i);
      }
      if (this.isHost) this.nameHeirs();
      this.tune();
      this.on.roster(this.here);
    }, wait);
  }

  private async knock(epoch: number, list: Broker[]): Promise<Answer> {
    let best: Outcome = 'unreachable';
    const rank: Record<Outcome, number> = { unreachable: 0, 'no-room': 1, held: 2, 'no-answer': 3, limited: 4, stranger: 5 };
    for (const b of list) {
      if (epoch !== this.epoch) throw 'cancelled';
      let peer: Peer;
      try { peer = await this.start(epoch, b, null); } catch (e) { if (e === 'cancelled') throw e; if (e === 'limited' || e === 'stranger') best = e; continue; }
      try {
        return await this.ask(epoch, peer, b);
      } catch (e) {
        peer.destroy();
        if (e === 'cancelled') throw e;
        if (rank[e as Outcome] > rank[best]) best = e as Outcome;
      }
    }
    throw best;
  }

  private ask(epoch: number, peer: Peer, broker: Broker): Promise<Answer> {
    return new Promise((resolve, reject) => {
      const conn = peer.connect(PREFIX + this.code, { reliable: true });
      let done = false;
      const end = (f: () => void): void => { if (!done) { done = true; clearTimeout(limit); f(); } };
      const limit = window.setTimeout(() => end(() => reject('no-answer')), KNOCK);
      peer.on('error', (e) => { if (e.type === 'peer-unavailable') end(() => reject('no-room')); else if (refusal(e)) end(() => reject(refusal(e))); });
      conn.on('data', (d) => end(() => (epoch === this.epoch ? resolve({ peer, conn, broker, first: d }) : reject('cancelled'))));
      conn.on('close', () => end(() => reject('no-answer')));
    });
  }

  private enter(epoch: number, answer: Answer): void {
    if (epoch !== this.epoch) { answer.peer.destroy(); return; }
    const { peer, conn, broker } = answer;
    this.peer = this.self = peer; this.broker = broker; this.named = false;
    this.links.set(-1, conn);
    this.heard.set(-1, Date.now());
    this.listen(conn);
    this.fromHost(answer.first);
  }

  private watch(): void {
    const now = Date.now();
    for (const peer of new Set([this.peer, this.self, ...this.oldDoors])) if (peer && peer.disconnected && !peer.destroyed && navigator.onLine !== false) {
      try { peer.reconnect(); } catch {}
    }
    for (const [i, at] of this.heard) {
      const conn = this.links.get(i);
      const silent = now - at, shut = conn?.open === false;
      if (this.isHost) { if (silent >= (shut ? DROPPED : SILENCE)) { this.dismiss(i); conn?.close(); } }
    }
    this.heed();
    this.askTime();
    this.tune();
    this.keepListed();
  }

  private heed(): void {
    if (this.isHost || this.me < 0 || this.returning) return;
    const at = this.heard.get(-1);
    if (this.mourning) this.grieve();
    else if (at !== undefined && (Date.now() - at >= (isCut(this.links.get(-1)) ? CUT_OFF : QUIET) || this.links.get(-1)?.open === false)) this.mourn(false);
  }

  private admit(conn: DataConnection, oldDoor: boolean): void {
    conn.on('open', () => {
      const taken = (): number[] => this.here, mark = markOf(conn);
      if (this.unwelcome(mark)) { this.turnAway(conn); return; }
      if (pickFree(this.everyone, this.castSize) < 0) { void conn.send({ t: 'full' } satisfies Message); setTimeout(() => conn.close(), 500); return; }
      this.atDoor.add(conn);
      void conn.send({ t: 'hello', v: PROTOCOL, taken: taken() } satisfies Message);
      let mine = -1;
      conn.on('data', (d) => {
        if (mine >= 0) { this.hears(conn, d); return; }
        if (isMessage(d) && d.t === 'taken') { this.yields(conn, d.studio); return; }
        if (!isMessage(d) || d.t !== 'pick') {
          if ((d as { t?: unknown } | null)?.t === 'pick' && (d as { v?: unknown }).v !== PROTOCOL) void conn.send({ t: 'mismatch' } satisfies Message);
          return;
        }
        if (d.v !== PROTOCOL) { void conn.send({ t: 'mismatch' } satisfies Message); return; }
        if (this.unwelcome(mark, d.k)) { this.atDoor.delete(conn); this.turnAway(conn); return; }
        if (oldDoor && !this.known.has(d.k)) { this.atDoor.delete(conn); void conn.send({ t: 'stale' } satisfies Message); window.setTimeout(() => conn.close(), SHOWN_OUT); return; }
        if (d.i >= this.castSize) { void conn.send({ t: 'hello', v: PROTOCOL, taken: taken() } satisfies Message); return; }
        const back = this.everyone.has(d.i) && d.i !== this.me && this.keys.get(d.i) === d.k;
        if (this.everyone.has(d.i) && !back) { void conn.send({ t: 'hello', v: PROTOCOL, taken: taken() } satisfies Message); return; }
        mine = d.i;
        this.atDoor.delete(conn);
        this.names.set(mine, d.name);
        this.marks.set(mine, mark ?? '');
        this.known.add(d.k);
        if (back) this.readmit(mine, conn); else this.seat(mine, conn, d.k);
      });
      conn.on('close', () => this.ends(conn));
    });
  }

  private seat(i: number, conn: DataConnection, key: string, id = conn.peer): void {
    const others = [...this.everyone];
    if (!this.expected.delete(i)) { this.media.delete(i); this.met.delete(i); }
    this.links.set(i, conn);
    this.heard.set(i, Date.now());
    this.everyone.add(i);
    this.keys.set(i, key);
    this.ids.set(i, id);
    this.nameHeirs();
    this.welcome(i, conn, others);
    this.relay({ t: 'join', i, id, name: this.nameOf(i) }, i);
    this.tellMarks();
    this.on.roster(this.here);
    this.on.arrived(i);
    this.tune();
  }

  private readmit(i: number, conn: DataConnection): void {
    const old = this.links.get(i);
    this.links.delete(i);
    old?.close();
    if (this.sharer === i) this.shareEnded(i);
    this.links.set(i, conn);
    this.heard.set(i, Date.now());
    this.welcome(i, conn, [...this.everyone].filter((g) => g !== i));
    this.ids.set(i, conn.peer);
    this.relay({ t: 'join', i, id: conn.peer, name: this.nameOf(i) }, i);
    this.nameHeirs();
    this.tellMarks();
    this.on.arrived(i);
    this.tune();
  }

  private welcome(i: number, conn: DataConnection, others: number[]): void {
    void conn.send({ t: 'welcome', you: i, taken: others, sharing: this.sharer, host: this.me, lock: this.locked, open: this.isPublic, about: this.about, out: [...this.keptOut], code: this.code, room: this.room, line: this.line, show: this.showing, channel: this.tuned, ids: [...this.ids].filter(([g]) => g !== i), names: [...this.names].filter(([g]) => g !== i), studio: this.den, media: [...this.media].filter(([g]) => g !== i) } satisfies Message);
  }

  private guestOf(conn: DataConnection): number {
    for (const [i, c] of this.links) if (c === conn) return i;
    return -1;
  }

  change(to: number): void {
    if (!this.peer || this.me < 0) return;
    if (this.isHost) this.grant(this.me, to);
    else this.send({ t: 'swap', from: this.me, to });
  }

  private grant(from: number, to: number): void {
    if (to >= this.castSize || to === from || this.here.includes(to) || !this.everyone.has(from)) {
      if (from === this.me) this.on.swapped(from, from);
      else void this.links.get(from)?.send({ t: 'swap', from, to: from } satisfies Message);
      return;
    }
    const m = { t: 'swap', from, to } satisfies Message;
    for (const conn of [...this.links.values(), ...this.atDoor]) if (conn.open) void conn.send(m);
    this.rename(from, to);
  }

  private rename(from: number, to: number): void {
    const move = <T>(map: Map<number, T>): void => {
      const v = map.get(from);
      if (v === undefined) return;
      map.delete(from); map.set(to, v);
    };
    move(this.links); move(this.heard); move(this.ids); move(this.voices); move(this.keys); move(this.marks); move(this.names); move(this.media); move(this.met); move(this.playing);
    if (this.everyone.delete(from)) this.everyone.add(to);
    this.expected.delete(to);
    if (this.sharer === from) this.sharer = to;
    if (this.film === from) this.film = to;
    if (this.hostIndex === from) this.hostIndex = to;
    this.line = this.line.map((i) => (i === from ? to : i));
    const wasMe = this.me === from;
    if (wasMe) this.me = to;
    if (this.me >= 0) {
      this.on.swapped(from, to);
      this.on.roster(this.here);
      this.on.changed();
    } else if (!this.returning) this.on.door([...this.everyone], false);
  }

  private dismiss(i: number): void {
    this.heard.delete(i);
    if (!this.links.delete(i)) return;
    this.everyone.delete(i);
    this.ids.delete(i);
    this.keys.delete(i); this.marks.delete(i);
    this.names.delete(i); this.media.delete(i);
    this.tune();
    this.relay({ t: 'leave', i }, i);
    this.nameHeirs();
    this.on.roster(this.here);
    if (this.sharer === i) this.shareEnded(i);
  }

  private fromGuest(i: number, data: unknown): void {
    const who = this.keys.get(i) ?? '';
    if (!this.messages.takes(who) || !isMessage(data)) return;
    if (data.t === 'state' && data.s.i === i) { this.on.state(data.s); this.relay(data, i); }
    else if (data.t === 'chat' && data.by === i) { if (!this.chats.takes(who)) return; this.on.chat(i, data.text); this.relay(data, i); }
    else if (data.t === 'notes' && data.by === i) { this.on.notes(i, data.n); this.relay(data, i); }
    else if (data.t === 'dealt') { this.on.dealt(data.dealt); this.relay(data, i); }
    else if (data.t === 'bet') this.on.bet(i, data.what, data.spot);
    else if (data.t === 'dart') this.on.dart(i, data.what, data.x, data.y);
    else if (data.t === 'chessmove') this.on.chessmove(i, data.what, data.spot);
    else if (data.t === 'pull') this.on.pull(i, data.nth, data.what, data.spot);
    else if (data.t === 'lay') this.on.lay(i, data.dish);
    else if (data.t === 'lift') this.on.lift(i, data.id);
    else if (data.t === 'feed') this.on.feed(i);
    else if (data.t === 'swap' && data.from === i) this.grant(i, data.to);
    else if (data.t === 'media' && data.by === i) { this.media.set(i, data.id); this.relay(data, i); this.tune(); }
    else if (data.t === 'channel') { this.tuned = data.i; this.on.channel(data.i); this.relay(data, i); }
    else if (data.t === 'ping') void this.links.get(i)?.send({ t: 'pong', c: data.c, h: this.clock.now() } satisfies Message);
    else if (data.t === 'ask') this.on.ask(i, data.ask);
    else if (data.t === 'cue') this.on.cue(i, data.mark, data.ok);
    else if (data.t === 'leave') { if (data.i === i) this.dismiss(i); }
    else if (data.t === 'ready') { if (i === this.line[0]) this.ready = data.n; }
    else if (data.t === 'share' && data.by === i) {
      if (data.on && this.locked) void this.links.get(i)?.send({ t: 'share', on: false, by: i } satisfies Message);
      else if (data.on) {
        if (this.sharer === this.me) this.studio.sendFilm(null);
        this.closeSent();
        this.sharer = i; this.stream = null; this.fromStudio = false;
        this.relay(data, i);
        this.tune();
      }
      else if (this.sharer === i) this.shareEnded(i, i);
    }
  }

  private shareEnded(by: number, knows = -1): void {
    this.relay({ t: 'share', on: false, by }, knows);
    this.endCalls();
    if (by === this.me) this.studio.sendFilm(null);
    this.stream = null; this.sharer = -1; this.film = -1; this.fromStudio = false;
    this.on.screen(null);
  }

  private relay(m: Message, except: number): void {
    for (const [i, conn] of this.links) if (i !== except && conn.open) void conn.send(m);
    if (m.t === 'join' || m.t === 'leave') for (const conn of this.atDoor) if (conn.open) void conn.send(m);
  }

  private nameLost(): void {
    if (!this.isHost) return;
    this.rehome([], 'The room moved while you were away · walking back in');
  }

  private fromHost(data: unknown): void {
    if (!isMessage(data)) return;
    if (data.t === 'mismatch' || (data.t === 'hello' && data.v !== PROTOCOL)) { this.fail(MISMATCH); return; }
    if (data.t === 'hello') {
      this.everyone = new Set(data.taken);
      for (const i of this.expected) if (!this.everyone.has(i)) this.expected.delete(i);
      if (this.returning && !this.asked) { this.pick(this.me); return; }
      if (this.returning) {
        this.returning = false; this.plan = null; this.me = -1;
        this.on.note('');
      }
      this.on.door(data.taken, this.asked); this.asked = false;
    } else if (data.t === 'welcome') {
      this.settle(data);
    } else if (data.t === 'reel') { this.clock.hint(data.h); if (this.me >= 0) this.on.reel(data.reel, data.next); }
    else if (data.t === 'pong') { this.clock.answer(data.c, data.h); if (!this.clock.sure) this.askTime(); }
    else if (data.t === 'stale') this.fail(STALE);
    else if (data.t === 'moved') this.move(data.code);
    else if (data.t === 'out') this.fail(PUT_OUT);
    else if (data.t === 'keepout') this.keptOut = data.out;
    else if (data.t === 'full') this.fail('The house is full');
    else if (data.t === 'over') this.fail('The host closed the room');
    else if (data.t === 'state') { if (data.s.i !== this.me) this.on.state(data.s); }
    else if (data.t === 'chat') { if (data.by !== this.me) this.on.chat(data.by, data.text); }
    else if (data.t === 'notes') { if (data.by !== this.me) this.on.notes(data.by, data.n); }
    else if (data.t === 'table') { if (this.me >= 0) this.on.table(data.table); }
    else if (data.t === 'dealt') { if (this.me >= 0) this.on.dealt(data.dealt); }
    else if (data.t === 'chess') { if (this.me >= 0) this.on.chess(data.match); }
    else if (data.t === 'darts') { if (this.me >= 0) this.on.darts(data.match); }
    else if (data.t === 'wheel') { if (this.me >= 0) this.on.wheel(data.wheel); }
    else if (data.t === 'slots') { if (this.me >= 0) this.on.slots(data.nth, data.slots); }
    else if (data.t === 'spread') { if (this.me >= 0) this.on.spread(data.spread); }
    else if (data.t === 'fed') { if (this.me >= 0) this.on.fed(data.by); }
    else if (data.t === 'join' || data.t === 'leave') {
      this.expected.delete(data.i);
      const over = data.t === 'leave' && data.i === this.hostIndex && this.me >= 0;
      if (data.t === 'join') { this.everyone.add(data.i); this.ids.set(data.i, data.id); this.names.set(data.i, data.name); } else { this.everyone.delete(data.i); this.ids.delete(data.i); this.names.delete(data.i); this.media.delete(data.i); this.marks.delete(data.i); }
      this.tune();
      if (this.me >= 0) this.on.roster(this.here);
      else if (!this.returning) this.on.door([...this.everyone], false);
      if (over) this.mourn(true);
    } else if (data.t === 'swap') {
      if (data.to === data.from) this.on.swapped(data.from, data.from); else this.rename(data.from, data.to);
    } else if (data.t === 'media') { this.media.set(data.by, data.id); this.tune(); }
    else if (data.t === 'show') { this.showing = data.on; this.on.show(data.on); }
    else if (data.t === 'channel') { this.tuned = data.i; this.on.channel(data.i); }
    else if (data.t === 'line') { this.line = data.line; this.tune(); this.tellReady(); }
    else if (data.t === 'marks') { for (const [i, mark] of data.marks) if (this.here.includes(i)) this.marks.set(i, mark); }
    else if (data.t === 'handover') {
      if (this.me < 0) return;
      this.line = [data.to, ...this.line.filter((i) => i !== data.to)];
      this.mourn(true, true);
    } else if (data.t === 'lock') { this.locked = data.on; this.on.changed(); }
    else if (data.t === 'open') { const turned = this.isPublic !== data.on; this.isPublic = data.on; this.about = data.about; this.on.changed(); if (turned && this.me >= 0) this.on.opened(data.on); }
    else if (data.t === 'share' && data.on) {
      if (this.sharer === this.me) { this.closeSent(); this.studio.sendFilm(null); this.sharer = -1; this.stream = null; }
      this.film = data.by;
      this.tune();
    } else if (data.t === 'share') {
      this.endCalls();
      if (data.by === this.me) this.studio.sendFilm(null);
      this.stream = null; this.sharer = -1; this.film = -1; this.fromStudio = false;
      if (data.by === this.me) this.on.unshare('host'); else this.on.screen(null);
    }
  }

  private move(code: string): void {
    if (code === this.code) return;
    const from = this.code, was = PREFIX + from, now = PREFIX + code, film = this.sentTo.get(was);
    this.code = code;
    this.once.add(was);
    if (this.ids.get(this.hostIndex) === was) this.ids.set(this.hostIndex, now);
    if (film) { this.sentTo.delete(was); this.sentTo.set(now, film); }
    this.on.moved(from, code);
    this.on.changed();
  }

  private hostLost(): void {
    if (this.isHost) return;
    if (this.returning && this.plan) {
      const plan = this.plan, epoch = ++this.epoch;
      this.peer?.destroy(); this.peer = null;
      this.links.delete(-1); this.heard.delete(-1); this.asked = false;
      this.follow(epoch, plan.after('no-answer', Date.now()));
      return;
    }
    if (!this.peer) return;
    if (this.me < 0) { this.fail('The host left'); return; }
    this.mourn(false);
  }

  private listen(conn: DataConnection): void {
    conn.on('data', (d) => this.hears(conn, d));
    conn.on('close', () => this.ends(conn));
  }

  private hears(conn: DataConnection, data: unknown): void {
    if (this.links.get(-1) === conn) {
      this.heard.set(-1, Date.now());
      if (this.mourning && !this.mourning.sure) this.mourning = null;
      this.fromHost(data);
      return;
    }
    const i = this.guestOf(conn);
    if (i >= 0) { this.heard.set(i, Date.now()); this.fromGuest(i, data); } else this.fromSpare(conn, data);
  }

  private ends(conn: DataConnection): void {
    this.atDoor.delete(conn); this.reports.delete(conn);
    const id = this.spares.get(conn);
    if (id !== undefined) {
      if (this.signs.has(conn)) this.dropped.add(id);
      this.dropSpare(conn);
      this.tellReady();
      if (this.mourning) this.grieve();
    }
    if (this.links.get(-1) === conn) { this.hostLost(); return; }
    if (this.isHost && this.guestOf(conn) >= 0) this.nameHeirs();
  }

  private nameHeirs(): void {
    const open = [...this.links].filter(([, c]) => c.open).map(([i]) => i), line = [...this.line.filter((i) => open.includes(i) || this.expected.has(i)), ...open.filter((i) => !this.line.includes(i))];
    if (line.join() === this.line.join()) return;
    this.nameLine(line);
  }

  private nameLine(line: number[]): void {
    if (line[0] !== this.line[0]) this.ready = 0;
    this.line = line;
    this.send({ t: 'line', line });
    this.tellMarks();
  }

  private tellMarks(): void {
    const marks = [...this.marks].filter(([i, mark]) => mark && this.links.has(i));
    if (marks.length) this.send({ t: 'marks', marks });
  }

  private tellReady(): void {
    if (!this.isHost && this.line[0] === this.me && this.me >= 0) this.send({ t: 'ready', n: [...this.spares.keys()].filter((c) => c.open).length });
  }

  private keepSpares(): void {
    if (this.mourning || this.returning || !this.self || this.me < 0) return;
    const now = Date.now(), { self } = this, wanted = new Set(this.here.filter((i) => i !== this.me && i !== this.hostIndex && !this.links.has(i)).flatMap((i) => this.ids.get(i) ?? []));
    for (const [conn, id] of [...this.spares]) if (!wanted.has(id) || (!conn.open && now - (this.tries.get(id)?.at ?? now) > SPARE_LIMIT)) { this.dropSpare(conn); conn.close(); }
    for (const id of [...this.tries.keys(), ...this.dropped, ...this.left]) if (!wanted.has(id)) { this.tries.delete(id); this.dropped.delete(id); this.left.delete(id); }
    if (this.isHost || self.disconnected) return;
    const kept = new Set(this.spares.values());
    for (const id of wanted) {
      const { at, n } = this.tries.get(id) ?? { at: -Infinity, n: 0 };
      if (kept.has(id) || this.left.has(id) || id < self.id || now - at < Math.min(SPARE_REST, SPARE_RETRY * 2 ** (n - 1))) continue;
      this.tries.set(id, { at: now, n: n + 1 });
      const conn = self.connect(id, { reliable: true });
      if (conn) this.holdSpare(conn, id);
    }
  }

  private holdSpare(conn: DataConnection, id: string): void {
    this.spares.set(conn, id);
    conn.on('open', () => {
      if (!this.spares.has(conn)) return;
      this.signs.set(conn, Date.now()); this.dropped.delete(id);
      const tried = this.tries.get(id);
      if (tried) tried.n = 1;
      this.tellReady();
      if (this.mourning) { void conn.send({ t: 'lost' } satisfies Message); this.grieve(); }
    });
    this.listen(conn);
  }

  private dropSpare(conn: DataConnection): void {
    this.spares.delete(conn); this.signs.delete(conn); this.reports.delete(conn);
    if (this.askedOf === conn) this.askedOf = null;
  }

  private forgetSpares(): void {
    const all = [...this.spares.keys()];
    this.spares.clear(); this.signs.clear(); this.reports.clear(); this.tries.clear(); this.left.clear(); this.dropped.clear(); this.askedOf = null; this.mourning = null; this.ready = 0;
    for (const conn of all) conn.close();
  }

  private standBy(conn: DataConnection): void {
    if (this.me < 0 || this.returning || this.whose(conn.peer) < 0) { conn.close(); return; }
    for (const [old, id] of [...this.spares]) if (id === conn.peer) { this.dropSpare(old); old.close(); }
    this.holdSpare(conn, conn.peer);
  }

  private whose(id: string | undefined): number {
    for (const [i, x] of this.ids) if (x === id && i !== this.me) return i;
    return -1;
  }

  private fromSpare(conn: DataConnection, data: unknown): void {
    const id = this.spares.get(conn);
    if (id === undefined || !isMessage(data)) return;
    this.signs.set(conn, Date.now());
    if (data.t === 'leave') this.parted(conn, id);
    else if (data.t === 'welcome') { if (this.mourning) this.adopt(conn, data); }
    else if (data.t === 'out') { if (conn === this.askedOf) this.fail(PUT_OUT); }
    else if (data.t === 'still') { if (this.mourning && (!this.mourning.sure || conn === this.askedOf)) this.walkBack(); }
    else if (data.t === 'lost') { void conn.send({ t: 'here' } satisfies Message); if (!this.isHost) this.answerStill(conn); }
    else if (data.t !== 'follow') return;
    else if (this.isHost) this.takeIn(conn, data);
    else {
      this.reports.set(conn, { said: data, at: Date.now() });
      if (this.mourning) this.grieve(); else this.answerStill(conn);
    }
  }

  private parted(conn: DataConnection, id: string): void {
    const i = this.whose(id);
    this.dropSpare(conn);
    this.left.add(id);
    conn.close();
    if (this.isHost && this.expected.has(i)) { this.forget(i); this.relay({ t: 'leave', i }, i); this.nameHeirs(); this.tune(); this.on.roster(this.here); }
    else if (this.mourning) { this.seeOff(); this.grieve(); }
  }

  private seeOff(): void {
    const gone = this.here.filter((i) => i !== this.me && i !== this.hostIndex && this.left.has(this.ids.get(i) ?? ''));
    if (!gone.length) return;
    for (const i of gone) this.forget(i);
    this.tune();
    this.on.roster(this.here);
  }

  private answerStill(conn: DataConnection): void {
    const { epoch } = this, asked = Date.now();
    window.setTimeout(() => { if (epoch === this.epoch && !this.mourning && !this.isHost && (this.heard.get(-1) ?? 0) > asked + LISTENING / 2 && conn.open) void conn.send({ t: 'still' } satisfies Message); }, LISTENING);
  }

  private mourn(sure: boolean, handed = false): void {
    if (this.isHost || this.me < 0 || this.returning) return;
    const was = this.mourning, now = Date.now();
    this.mourning = { since: was?.since ?? now, sure: sure || !!was?.sure, handed: handed || !!was?.handed, asking: was?.asking ?? -1, turn: was?.turn ?? now };
    if (!was) {
      this.askedOf = null;
      this.seeOff();
      for (const conn of this.spares.keys()) if (conn.open) void conn.send({ t: 'lost' } satisfies Message);
      window.setTimeout(() => this.grieve(), MUTE);
    }
    this.grieve();
  }

  private askIn(conn: DataConnection): void {
    this.askedIn = Date.now(); this.askedOf = conn;
    if (this.self) void conn.send({ t: 'follow', k: this.key, name: this.myName, id: this.self.id } satisfies Message);
  }

  private spareTo(i: number): DataConnection | undefined {
    const id = this.ids.get(i);
    return [...this.spares].find(([, x]) => x === id)?.[0];
  }

  private isAway(i: number): boolean {
    const id = this.ids.get(i) ?? '', conn = this.spareTo(i), since = this.mourning?.since ?? Infinity;
    if (this.left.has(id) || !conn) return this.left.has(id) || this.dropped.has(id);
    return conn.open && (isCut(conn) || (Date.now() - since >= MUTE && (this.signs.get(conn) ?? 0) < since));
  }

  private get order(): number[] {
    const { here, line } = this;
    return [...line.filter((i) => here.includes(i)), ...successors(here, -1).filter((i) => !line.includes(i))];
  }

  private grieve(): void {
    const m = this.mourning;
    if (!m) return;
    const now = Date.now(), shut = m.sure || this.links.get(-1)?.open !== true, given = this.line[0] === this.hostIndex;
    if (given && !this.here.includes(this.hostIndex)) { this.walkBack(); return; }
    const next = given ? this.hostIndex : this.order.find((i) => i === this.me || (i !== this.hostIndex && !this.isAway(i))) ?? this.me;
    if (next !== m.asking) { m.asking = next; m.turn = now; }
    const late = now - m.turn >= MOURNING;
    if (next === this.me) {
      const others = this.here.filter((i) => i !== this.me && i !== this.hostIndex && !this.isAway(i));
      const agree = new Set([...this.reports].filter(([c, r]) => c.open && now - r.at < FRESH).map(([c]) => this.whose(this.spares.get(c)))), n = others.filter((i) => agree.has(i)).length;
      if (m.sure || (n > 0 && (n === others.length || (now - m.since >= DOUBT && n * 2 > others.length)))) { this.inherit(m.handed); return; }
      if (late || (shut && !others.some((i) => this.spareTo(i)?.open))) this.walkBack();
      return;
    }
    const conn = this.spareTo(next);
    if (late || (shut && !conn && !given)) this.walkBack();
    else if (conn?.open && (conn !== this.askedOf || now - this.askedIn >= LISTENING)) this.askIn(conn);
  }

  private walkBack(): void {
    const { hostIndex, mourning } = this;
    this.rehome(this.order.filter((i) => i === this.me || ((mourning?.handed || i !== hostIndex) && !this.isAway(i))), mourning?.handed ? 'Changing host' : 'Lost the room · getting back in');
  }

  private forget(i: number): void {
    this.everyone.delete(i); this.expected.delete(i); this.ids.delete(i); this.keys.delete(i); this.marks.delete(i); this.names.delete(i); this.media.delete(i);
  }

  private inherit(stays: boolean): void {
    const was = this.hostIndex, line = this.links.get(-1), name = this.ids.get(was), reports = [...this.reports].filter(([c]) => c.open);
    const away = this.here.filter((i) => i !== this.me && i !== was && this.isAway(i)), epoch = ++this.epoch;
    clearTimeout(this.timer);
    this.mourning = null; this.reports.clear(); this.links.clear(); this.heard.clear();
    if (stays && line && name) { this.once.add(name); this.spares.set(line, name); } else { this.forget(was); line?.close(); }
    this.expected = new Set(this.here.filter((i) => i !== this.me));
    this.everyone = new Set([this.me]); this.ids.set(this.me, this.self!.id); this.names.set(this.me, this.myName);
    this.keys = new Map([[this.me, this.key]]); this.known.add(this.key);
    this.isHost = true; this.named = false; this.hostIndex = this.me; this.line = this.line.filter((i) => i !== this.me); this.ready = 0;
    this.sharer = this.film === was && !stays ? -1 : this.film;
    if (this.sharer !== this.me && !this.fromStudio) {
      const shown = this.stream;
      this.endCalls(); this.stream = null;
      if (this.sharer < 0 && shown) this.on.screen(null);
    }
    this.listing = false; this.listedAs = ''; this.listDue = 0; this.unlistedSaid = false; this.onList = false; this.listings++;
    this.on.ownTime(0);
    this.on.roster(this.here);
    this.on.changed();
    for (const [conn, { said }] of reports) this.takeIn(conn, said);
    this.tune();
    if (away.length) this.expectOthers(epoch, DROPPED, away);
    this.expectOthers(epoch, EXPECT_LONGER);
    void this.takeName(epoch);
  }

  private takeIn(conn: DataConnection, { k, name, id }: Said<'follow'>): void {
    const vouched = this.spares.get(conn), i = this.whose(vouched);
    this.dropSpare(conn);
    if (i < 0 || this.everyone.has(i)) { conn.close(); return; }
    if (this.unwelcome(this.marks.get(i) ?? null, k)) { this.turnAway(conn); return; }
    this.names.set(i, name);
    this.known.add(k);
    this.seat(i, conn, k, conn.peer === vouched && !vouched.startsWith(PREFIX) ? vouched : id);
  }

  private async takeName(epoch: number): Promise<void> {
    const mine = (): boolean => epoch === this.epoch && this.isHost && !this.named;
    for (let k = 0; mine() && this.broker; k++) {
      let why: unknown;
      try {
        const peer = await this.start(epoch, this.broker, PREFIX + this.code);
        if (!mine()) { peer.destroy(); return; }
        this.peer = peer; this.named = true;
        this.on.changed();
        this.expectOthers(epoch);
        this.keepListed();
        return;
      } catch (e) { why = e; }
      if (!mine()) return;
      if (why === 'held' && k % ASK_HOLDER === ASK_HOLDER - 1 && !(await this.askHolder(epoch))) return;
      await new Promise((r) => window.setTimeout(r, NAME_RETRY[Math.min(k, NAME_RETRY.length - 1)]));
    }
  }

  private async askHolder(epoch: number): Promise<boolean> {
    if (!this.self || !this.broker) return true;
    try {
      const { conn, first } = await this.ask(epoch, this.self, this.broker);
      if (!isMessage(first) || first.t !== 'hello') { conn.close(); return true; }
      const stays = await new Promise<boolean>((resolve) => {
        conn.on('data', (d) => { if (isMessage(d) && d.t === 'still') resolve(true); });
        conn.on('close', () => resolve(false));
        void conn.send({ t: 'taken', studio: this.den } satisfies Message);
        window.setTimeout(() => resolve(false), LISTENING * 2);
      });
      conn.close();
      if (!stays || epoch !== this.epoch) return true;
      this.rehome([], 'The room moved while you were away · walking back in');
      return false;
    } catch { return true; }
  }

  private yields(conn: DataConnection, studio: string): void {
    if (studio !== this.den) return;
    const now = Date.now();
    if ([...this.links].some(([i, c]) => c.open && now - (this.heard.get(i) ?? 0) < LISTENING)) { void conn.send({ t: 'still' } satisfies Message); return; }
    this.rehome([], 'The room moved while you were away · walking back in');
  }

  private adopt(conn: DataConnection, data: Said<'welcome'>): void {
    const line = this.links.get(-1);
    if (data.you !== this.me) return;
    this.epoch++;
    this.dropSpare(conn);
    this.links.clear(); this.heard.clear();
    this.links.set(-1, conn); this.heard.set(-1, Date.now());
    if (line !== conn) line?.close();
    this.settle(data);
  }

  private settle(data: Said<'welcome'>): void {
    const { mourning, film } = this, seamless = mourning !== null && data.you === this.me;
    if (seamless) {
      if (!mourning.handed) this.forget(this.hostIndex);
      else { const id = this.ids.get(this.hostIndex); if (id) this.once.add(id); }
      this.expected = new Set(this.here.filter((i) => i !== this.me));
    }
    this.mourning = null;
    this.me = data.you; this.hostIndex = data.host; this.line = data.line; this.locked = data.lock; this.isPublic = data.open; this.about = data.about; this.keptOut = data.out; this.move(data.code); this.room = data.room;
    this.asked = false; this.returning = false; this.plan = null; this.showing = data.show;
    this.everyone = new Set([...data.taken, data.you]);
    for (const i of this.everyone) this.expected.delete(i);
    this.ids = new Map([...this.kept(this.ids), ...data.ids]);
    this.names = new Map([...this.kept(this.names), ...data.names]);
    this.media = new Map([...this.kept(this.media), ...data.media]);
    if (!seamless) this.met.clear();
    this.film = data.sharing;
    if (seamless && this.sharer === this.me && data.sharing !== this.me) { this.carried = this.stream; this.endCalls(); this.stream = null; this.sharer = -1; }
    else if (seamless && film >= 0 && film !== this.me && data.sharing < 0) { this.endCalls(); this.stream = null; this.fromStudio = false; this.on.screen(null); }
    if (this.den !== data.studio) { this.studio.leave(); this.entering = ''; this.den = data.studio; }
    if (!seamless) { this.on.note(''); this.on.assigned(data.you); }
    this.on.show(data.show);
    if (!seamless || this.tuned !== data.channel) { this.tuned = data.channel; this.on.channel(data.channel); }
    this.on.roster(this.here);
    this.on.changed();
    this.expectOthers(this.epoch, seamless ? EXPECT_LONGER + EXPECT : EXPECT);
    this.shareAgain();
    this.enterStudio();
    this.tune();
    this.tellReady();
    this.askTime();
  }

  giveHost(to: number): void {
    if (!this.isHost || !this.peer || !this.broker || this.giving || to === this.me || !this.links.has(to)) return;
    const { epoch, broker } = this, from = Date.now(), target = this.links.get(to);
    this.giving = true;
    if (this.line[0] !== to) this.nameLine([to, ...this.line.filter((i) => i !== to)]);
    let next: Peer | null = null, tried = this.self !== this.peer;
    if (!tried) void this.start(epoch, broker, null).then((peer) => { next = peer; if (!this.giving) peer.destroy(); }, () => {}).finally(() => { tried = true; });
    const look = (): void => {
      const now = target ? this.guestOf(target) : -1;
      if (epoch !== this.epoch || !this.isHost || now < 0) { this.giving = false; next?.destroy(); return; }
      if ((!tried || this.ready < this.links.size - 1) && Date.now() - from < HAND_LIMIT) { window.setTimeout(look, HAND_LOOK); return; }
      this.giving = false;
      this.hand(now, next);
    };
    look();
  }

  private hand(to: number, next: Peer | null): void {
    this.line = [to, ...this.line.filter((i) => i !== to)];
    this.send({ t: 'handover', to });
    const line = this.links.get(to)!, others = [...this.links.values(), ...this.atDoor].filter((c) => c !== line), { me, self } = this;
    window.setTimeout(() => { for (const conn of others) conn.close(); }, PART);
    if (this.self === this.peer && !next) {
      const order = [to, ...successors(this.everyone, to)], epoch = this.epoch;
      window.setTimeout(() => { if (epoch === this.epoch && this.isHost) this.rehome(order, 'Changing host'); }, GOODBYE);
      return;
    }
    this.epoch++;
    for (const door of [...this.oldDoors, this.peer!]) { door.disconnect(); this.shutDoors.push(door); }
    this.oldDoors = [];
    this.peer = this.self = next ?? self;
    this.ids.set(me, this.self!.id);
    this.isHost = false; this.named = false; this.hostIndex = to; this.film = this.sharer;
    if (this.sharer !== me) this.sharer = -1;
    this.atDoor.clear(); this.links.clear(); this.heard.clear();
    this.links.set(-1, line); this.heard.set(-1, Date.now());
    this.expected = new Set(this.here.filter((i) => i !== me));
    this.everyone = new Set([me]);
    this.mourning = { since: Date.now(), sure: true, handed: true, asking: to, turn: Date.now() };
    void line.send({ t: 'follow', k: this.key, name: this.myName, id: this.self!.id } satisfies Message);
    this.on.roster(this.here);
    this.on.changed();
  }

  private rehome(line: number[], note: string): void {
    const me = this.me, wasSharing = this.sharer === me;
    this.forgetSpares();
    if (wasSharing) this.carried = this.stream;
    this.isHost = false;
    this.line = [];
    this.asked = false;
    this.atDoor.clear();
    const epoch = ++this.epoch;
    clearTimeout(this.timer);
    this.endCalls();
    this.endCalled();
    this.ids.clear(); this.keys.clear(); this.marks.clear();
    this.links.clear(); this.heard.clear();
    for (const p of [this.peer, this.self, ...this.closeDoors()]) p?.destroy();
    this.peer = this.self = null; this.named = false;
    if (this.stream && !wasSharing) this.on.screen(null);
    this.stream = null; this.sharer = -1; this.film = -1; this.fromStudio = false;
    this.expected = new Set(this.here.filter((i) => i !== me));
    this.everyone = new Set([me]);
    this.on.roster(this.here);
    this.on.note(note);
    this.returning = true;
    this.plan = new Rejoin(line, me, Date.now());
    this.follow(epoch, this.plan.next(Date.now()));
  }

  private follow(epoch: number, step: Step): void {
    const plan = this.plan;
    if (epoch !== this.epoch || !plan) return;
    if (step.act === 'stop') { this.fail('The room closed'); return; }
    if (step.act === 'wait') { this.timer = window.setTimeout(() => this.follow(epoch, plan.next(Date.now())), step.ms); return; }
    if (step.act === 'claim') {
      this.claim(epoch).then(
        () => { if (epoch === this.epoch) { this.returning = false; this.plan = null; this.on.note(''); this.shareAgain(); } },
        (why: unknown) => { if (why !== 'cancelled') this.follow(epoch, plan.after(why as Outcome, Date.now())); },
      );
      return;
    }
    void brokers(this.broker).then((list) => this.knock(epoch, list)).then(
      (answer) => this.enter(epoch, answer),
      (why: unknown) => { if (why !== 'cancelled') this.follow(epoch, plan.after(why as Outcome, Date.now())); },
    );
  }

  private send(m: Message): void {
    for (const conn of this.links.values()) if (conn.open) void conn.send(m);
  }

  private receive(call: MediaConnection): void {
    const meta = call.metadata as { kind?: unknown; from?: unknown } | undefined;
    if (meta?.kind === 'voice') { this.receiveVoice(call, meta.from, 0); return; }
    const known = this.isHost ? !this.locked && [...this.links.keys()].some((i) => this.ids.get(i) === call.peer) : call.peer === this.ids.get(this.hostIndex);
    if (!known) { call.close(); return; }
    this.calls.push(call);
    call.answer();
    call.on('stream', (stream) => {
      if (this.stream === stream) return;
      if (this.fromStudio) { call.close(); return; }
      if (this.sharer === this.me) {
        for (const c of this.calls) if (c !== call) c.close();
        this.calls = [call];
        this.closeSent();
        this.studio.sendFilm(null);
        this.sharer = -1;
      }
      this.stream = stream;
      this.on.screen(stream);
      if (this.isHost) { this.closeSent(); this.sendFilm(); }
    });
  }

  private receiveVoice(call: MediaConnection, from: unknown, waited: number): void {
    const i = typeof from === 'number' ? from : -1;
    if (this.ids.get(i) === call.peer && this.mouth && this.me >= 0) {
      this.voices.get(i)?.close();
      call.answer(this.mouth);
      this.hear(i, call);
    } else if (waited < 4000) {
      window.setTimeout(() => this.receiveVoice(call, from, waited + 500), 500);
    } else call.close();
  }

  private endCalls(): void {
    for (const call of this.calls) call.close();
    this.calls = [];
    this.closeSent();
  }
}
