import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromPack, Look, ToPack } from '../src/film/pack.worker';

class FakePacker {
  static all: FakePacker[] = [];
  heard: ToPack[] = []; ended = false;
  onmessage: (e: { data: FromPack }) => void = () => {}; onerror: () => void = () => {};
  constructor() { FakePacker.all.push(this); }
  postMessage(m: ToPack): void { this.heard.push(m); }
  terminate(): void { this.ended = true; }
  say(m: FromPack): void { this.onmessage({ data: m }); }
}
vi.stubGlobal('Worker', FakePacker);
const store = { free: 4e9, up: 1e8, closed: [] as string[], opened: [] as number[], refuse: '', wait: null as Promise<void> | null };
vi.mock('../src/film/store', async (real) => {
  const { Refusal } = await real<{ Refusal: new (why: string) => Error }>();
  return {
    Refusal, freeRoom: async () => store.free, measure: async () => store.up,
    openFilm: async (size: number) => { store.opened.push(size); await store.wait; if (store.refuse) throw store.refuse === 'crash' ? new Error('x') : new Refusal(store.refuse); return { id: 'film', key: 'key' }; },
    closeFilm: (id: string, key: string) => { store.closed.push(`${id} ${key}`); },
  };
});
const { isSubtitles, Sending } = await import('../src/film/sending');

const LOOK: Look = { long: 600, width: 1920, height: 1080, plays: true, reads: true, codec: 'avc', sounds: [], inside: [] };
const sound = (n: number, more: object = {}): Look['sounds'][number] => ({ n, code: '', name: '', channels: 2, plays: true, chosen: false, ...more });
const film = (bytes = 1e8): File => ({ name: 'The.Lost_World.1925.mkv', size: bytes }) as File;
const settle = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
let changes: number;
const take = (look: Partial<Look> | null = {}, bytes?: number): { s: InstanceType<typeof Sending>; w: FakePacker } => {
  const s = new Sending(film(bytes), () => { changes++; }), w = FakePacker.all.at(-1)!;
  if (look) w.say({ say: 'look', look: { ...LOOK, ...look } });
  return { s, w };
};
beforeEach(() => { FakePacker.all = []; changes = 0; Object.assign(store, { free: 4e9, up: 1e8, closed: [], opened: [], refuse: '', wait: null }); });
afterEach(() => { vi.restoreAllMocks(); });

describe('a film from this computer', () => {
  it('is looked at, and then ready to be put on under its own name', () => {
    const { s, w } = take(null);
    expect(w.heard).toEqual([{ do: 'look', file: s.file }]); expect(s.state).toBe('looking'); expect(s.title).toBe('The Lost World 1925'); expect(s.percent).toBe(0); expect(s.nearly).toBe(0);
    w.say({ say: 'look', look: LOOK }); expect(s.state).toBe('ready'); expect(changes).toBe(1); expect(s.place).toBeNull();
  });
  it('starts for the room once enough of it is there, and is then sent to the end', async () => {
    const { s, w } = take(); let begun: string | null = null;
    void s.start().then((why) => { begun = why; }); await settle();
    expect(s.state).toBe('starting'); expect(w.heard.at(-1)).toMatchObject({ do: 'send', job: { id: 'film', key: 'key', title: 'The Lost World 1925', long: 600, plan: { copy: true } } });
    w.say({ say: 'sent', ready: 8 }); await settle(); expect(begun).toBeNull(); expect(s.nearly).toBe(50); expect(s.percent).toBe(1);
    w.say({ say: 'sent', ready: 16 }); await settle(); expect(begun).toBe(''); expect(s.state).toBe('sending'); expect(s.nearly).toBe(99);
    expect(s.place).toEqual({ id: 'film', key: 'key' });
    w.say({ say: 'done' }); expect(s.state).toBe('done'); expect(s.percent).toBe(100); expect(w.ended).toBe(true); expect(store.closed).toEqual([]);
  });
  it('shorter than that starts just before its end, or when it is all there', async () => {
    const short = take({ long: 10 }); void short.s.start(); await settle();
    short.w.say({ say: 'sent', ready: 7 }); expect(short.s.state).toBe('starting'); short.w.say({ say: 'sent', ready: 8 }); expect(short.s.state).toBe('sending');
    const tiny = take({ long: 3 }); let begun: string | null = null; void tiny.s.start().then((w) => { begun = w; }); await settle();
    tiny.w.say({ say: 'done' }); await settle(); expect(begun).toBe(''); expect(tiny.s.state).toBe('done');
  });
  it('is only started once', async () => { const { s } = take(); void s.start(); await s.start(); await settle(); expect(store.opened).toHaveLength(1); });
  it('that no browser here can read is turned away, saying what it is', () => {
    const a = take({ plays: false, reads: false, codec: 'hevc' }), b = take({ plays: false, reads: false, codec: 'mpeg2' }), c = take({ plays: false });
    expect(a.s).toMatchObject({ state: 'failed', why: 'This browser cannot read H.265 video. Share your screen instead' }); expect(b.s.why).toContain('that kind of video'); expect(c.s.state).toBe('ready'); expect(a.w.ended).toBe(true);
  });
  it.each([
    ['a hopeless line', { up: 5e5 }, {}, 'Your connection sends too slowly for a video'],
    ['no room', { free: 1e6 }, {}, 'There is no room for a video this long right now'],
    ['a line too slow for a film that cannot be made smaller', { up: 6e6 }, { reads: false }, 'Your connection is too slow for this video as it is, and this browser cannot make it smaller'],
  ])('is refused for %s, before a place is taken for it', async (_n, line, look, why) => {
    Object.assign(store, line); const { s } = take(look, 9e8);
    expect(await s.start()).toBe(why); expect(s.state).toBe('failed'); expect(store.opened).toEqual([]); expect(store.closed).toEqual([]);
  });
  it('passes on why the store refused, and never the words of a crash', async () => {
    store.refuse = 'Full'; expect(await take().s.start()).toBe('Full'); store.refuse = 'crash'; expect(await take().s.start()).toBe('Videos cannot be sent right now');
  });
  it('gives its place back when it fails before it has begun, but keeps what the room is already watching', async () => {
    const early = take(); const said = early.s.start(); await settle(); early.w.say({ say: 'failed', why: 'Broken' });
    expect(await said).toBe('Broken'); expect(store.closed).toEqual(['film key']); expect(early.s.place).toBeNull();
    store.closed = []; const late = take(); void late.s.start(); await settle(); late.w.say({ say: 'sent', ready: 20 }); late.w.onerror();
    expect(late.s.state).toBe('failed'); expect(store.closed).toEqual([]);
  });
  it('gives its place back when it is stopped, even while the place was still being asked for', async () => {
    const a = take(); const said = a.s.start(); await settle(); a.s.stop(); expect(await said).toBe(''); expect(store.closed).toEqual(['film key']); expect(a.w.ended).toBe(true);
    store.closed = []; let give = (): void => {}; store.wait = new Promise((r) => { give = r; });
    const b = take(); void b.s.start(); await settle(); b.s.stop(); expect(store.closed).toEqual([]); give(); await settle(); expect(store.closed).toEqual(['film key']); expect(b.w.heard.some((m) => m.do === 'send')).toBe(false);
  });
});

describe('what goes with a film', () => {
  it('is the sound its maker chose, or else the first that can be sent, and a warning when there is none', () => {
    expect(take({ sounds: [sound(1), sound(2, { chosen: true })] }).s.sound).toBe(2);
    expect(take({ sounds: [sound(1, { plays: false, chosen: true }), sound(2), sound(3)] }).s).toMatchObject({ sound: 2, warning: '' });
    expect(take({ sounds: [sound(1, { plays: false })] }).s.warning).toContain('silent'); expect(take().s).toMatchObject({ sound: 0, warning: '' });
    expect(take({ sounds: [sound(1), sound(2, { plays: false }), sound(3, { name: 'Remarks' })] }).s.sounds).toEqual([{ n: 1, name: 'Sound 1' }, { n: 3, name: 'Remarks' }]);
  });
  it('is the subtitles inside it, and before them those somebody adds, which are then on', async () => {
    const { s, w } = take({ inside: [{ n: 4, code: 'en', name: '' }] }); expect(s.pick).toBe(-1);
    const file = (name: string, text: string): File => new File([text], name);
    expect(await s.add([file('film.fr.srt', '1\n00:00:01,000 --> 00:00:02,000\nBonjour\n'), file('empty.srt', '')])).toBe('There are no subtitles in empty.srt');
    expect(s.tracks.map((t) => t.code)).toEqual(['fr', 'en']); expect(s.pick).toBe(0);
    void s.start(); await settle(); expect(w.heard.at(-1)).toMatchObject({ job: { pick: s.named[0].code, tracks: [{ code: 'fr' }, { n: 4 }] } });
  });
  it('knows a subtitle file by its name', () => { expect(['a.srt', 'a.VTT', 'a.ass', 'a.ssa', 'a.srt.mkv', 'srt'].map((name) => isSubtitles({ name } as File))).toEqual([true, true, true, true, false, false]); });
});
