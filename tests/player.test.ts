import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Added } from '../src/film/late';
import { FilePlayer, TubePlayer } from '../src/show/player';
import { fakePage, type FakeElement, FakeFrame, FakeVideo } from './fake-page';

let hear: Set<(e: unknown) => void>, failed: string[], ended: number;
const on = { failed: (why: string) => { failed.push(why); }, ended: () => { ended++; } };
beforeEach(() => {
  vi.useFakeTimers(); fakePage(); hear = new Set(); failed = []; ended = 0;
  vi.stubGlobal('devicePixelRatio', 1); vi.stubGlobal('location', { origin: 'https://club.test' });
  vi.stubGlobal('addEventListener', (_: string, f: (e: unknown) => void) => hear.add(f));
  vi.stubGlobal('removeEventListener', (_: string, f: (e: unknown) => void) => hear.delete(f));
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a video from YouTube', () => {
  const PLAYING = 1, PAUSED = 2, ENDED = 0, BUFFERING = 3;
  let tube: TubePlayer;
  const frame = (): FakeFrame => FakeFrame.all.at(-1)!;
  const says = (info: unknown, event = 'infoDelivery', source: unknown = frame().contentWindow): void => { for (const f of hear) f({ source, data: JSON.stringify({ event, info }) }); };
  const last = (func: string): unknown[] | undefined => frame().orders(func).at(-1);
  beforeEach(() => { tube = new TubePlayer('abc', 30.7, on); });

  it('starts in silence, at the second the room is at, and nowhere but in our page', () => {
    const at = new URL(frame().src);
    expect([at.host, at.pathname, at.searchParams.get('start'), at.searchParams.get('mute'), at.searchParams.get('origin')]).toEqual(['www.youtube-nocookie.com', '/embed/abc', '30', '1', 'https://club.test']);
    expect([tube.state, tube.position()]).toEqual(['loading', 30.7]);
  });
  it('is asked to speak until it does, and is loaded anew when it never does', () => {
    frame().dispatchEvent(new Event('load')); vi.advanceTimersByTime(1400);
    expect(frame().told.filter((m) => m.event === 'listening').length).toBeGreaterThan(1);
    vi.advanceTimersByTime(2500); expect(FakeFrame.all).toHaveLength(2);
    says({}); vi.advanceTimersByTime(30_000); expect(FakeFrame.all).toHaveLength(2);
  });
  it('is given twelve seconds when even its page does not load', () => { vi.advanceTimersByTime(11_500); expect(FakeFrame.all).toHaveLength(1); vi.advanceTimersByTime(1500); expect(FakeFrame.all).toHaveLength(2); });
  it('is told its speed and its sound as soon as it speaks', () => {
    tube.setRate(1.5); tube.setVolume(0.35); tube.hush(false); frame().told = [];
    says({});
    expect([last('setPlaybackRate'), last('setVolume'), frame().orders('unMute').length, frame().orders('mute').length]).toEqual([[1.5], [35], 1, 0]);
  });
  it('is muted when hushed or turned right down, and told again and again, since it forgets', () => {
    says({}); tube.hush(false); tube.setVolume(0); expect(frame().told.at(-1)?.func).toBe('mute');
    tube.setVolume(0.5); expect(frame().told.at(-1)?.func).toBe('unMute');
    tube.hush(true); expect(frame().told.at(-1)?.func).toBe('mute');
    frame().told = []; vi.advanceTimersByTime(700); expect(last('setVolume')).toEqual([50]);
  });
  it('plays, stops and jumps when it is told to', () => {
    tube.play(); tube.pause(); tube.seek(90);
    expect(frame().told.map((m) => [m.func, m.args])).toEqual([['playVideo', []], ['pauseVideo', []], ['seekTo', [90, true]]]);
    expect(tube.position()).toBe(90);
  });
  it('counts as loading until it is really where it was sent', () => {
    says({ playerState: PLAYING, currentTime: 2 }); expect(tube.state).toBe('loading');
    says({ currentTime: 31 }); expect(tube.state).toBe('playing');
    says({ playerState: PAUSED }); expect(tube.state).toBe('paused');
    says({ playerState: BUFFERING }); expect(tube.state).toBe('loading');
  });
  it('runs on between two words from it, at its own speed, but never more than a second ahead', () => {
    vi.advanceTimersByTime(100); tube.setRate(2); says({ playerState: PLAYING, currentTime: 31 });
    vi.advanceTimersByTime(500); expect(tube.position()).toBeCloseTo(32);
    vi.advanceTimersByTime(5000); expect(tube.position()).toBeCloseTo(33);
    says({ playerState: PAUSED }); expect(tube.position()).toBe(31);
  });
  it('says once that it is over, and only then', () => { says({ playerState: PLAYING }); expect(ended).toBe(0); says({ playerState: ENDED }); expect(ended).toBe(1); says({ playerState: ENDED }); expect([tube.state, ended]).toEqual(['ended', 1]); });
  it('tells why it will not play', () => {
    for (const code of [100, 101, 150, 5]) says(code, 'onError');
    expect(failed).toEqual(['YouTube no longer has that video', 'Its owner does not let that video play outside YouTube', 'Its owner does not let that video play outside YouTube', 'YouTube cannot play that video here']);
  });
  it('tells its title, length, sizes and speeds, and whether it is live', () => {
    says({ videoData: { title: ' Metropolis ', isLive: true }, duration: 600, availableQualityLevels: ['hd1080', 'large', 'tiny'], playbackQuality: 'hd720', availablePlaybackRates: [0.1, 0.25, 1, 2, 4, 'x'] });
    expect([tube.title, tube.live, tube.long, tube.heights, tube.height, tube.rates]).toEqual(['Metropolis', true, 600, [1080, 480], 720, [0.25, 1, 2]]);
    says({ videoData: { title: '' } }); expect([tube.title, tube.live]).toEqual(['Metropolis', false]);
  });
  it('believes nobody but its own frame, and nothing that is not JSON', () => {
    says({ duration: 5 }, 'infoDelivery', {}); for (const f of hear) f({ source: frame().contentWindow, data: 'nonsense' });
    expect(tube.long).toBe(0);
  });
  it('can be skipped in unless it says otherwise once it plays', () => {
    says({ progressState: { allowSeeking: false } }); expect(tube.skips).toBe(true);
    says({ playerState: PLAYING }); says({ progressState: { allowSeeking: false } }); expect(tube.skips).toBe(false);
  });
  it('shows the subtitles asked for: its own, translated, or none', () => {
    says({ captions: { tracklist: [{ languageCode: 'de', displayName: 'German', is_translateable: true }, { languageCode: 'en', displayName: 'English', kind: 'asr', is_translateable: true }], translationLanguages: [{ languageCode: 'fr', languageName: 'French' }] } });
    expect([tube.tracks.map((t) => t.code), tube.translations.map((t) => t.code)]).toEqual([['de', 'en'], ['fr']]);
    tube.setSubtitles({ code: 'en', size: 2 });
    expect(frame().orders('setOption').slice(-2)).toEqual([['captions', 'track', { languageCode: 'en', kind: 'asr' }], ['captions', 'fontSize', 2]]);
    tube.setSubtitles({ code: 'fr', size: 2 });
    expect(frame().orders('setOption').at(-2)).toEqual(['captions', 'track', { languageCode: 'de', translationLanguage: { languageCode: 'fr', languageName: 'French' } }]);
    tube.setSubtitles({ code: '', size: 2 }); expect(last('setOption')).toEqual(['captions', 'track', {}]);
  });
  it('is told its subtitles again when it starts to play, since it forgets them', () => {
    says({ captions: { track: { languageCode: 'en', displayName: 'English' } } }); tube.setSubtitles({ code: 'en', size: 2 }); frame().told = [];
    says({ playerState: PLAYING }); expect(frame().orders('setOption')[0]).toEqual(['captions', 'track', { languageCode: 'en' }]);
    frame().told = []; says({ playerState: PLAYING }); expect(frame().orders('setOption')).toEqual([]);
  });
  it('offers no translation when it has nothing that can be translated', () => {
    says({ captions: { tracklist: [{ languageCode: 'en' }], translationLanguages: [{ languageCode: 'fr' }] } }); expect(tube.translations).toEqual([]);
  });
  it('may start by itself, and is never reached by the Tab key', () => { expect((frame() as unknown as HTMLIFrameElement).allow).toContain('autoplay'); expect((frame() as unknown as HTMLIFrameElement).tabIndex).toBe(-1); });
  it('is loaded anew at a whole second, and takes the size it is given', () => {
    tube.setHeight(1080); expect([frame().width, frame().height]).toEqual(['1920', '1080']);
    tube.reload(75.9); expect([new URL(frame().src).searchParams.get('start'), tube.position(), frame().width]).toEqual(['75', 75, '1920']);
  });
  it('leaves nothing running when it is put away', () => {
    says({}); tube.dispose(); frame().told = []; vi.advanceTimersByTime(20_000);
    expect([hear.size, frame().told, FakeFrame.all.length, (tube.el as unknown as FakeElement).removed]).toEqual([0, [], 1, true]);
  });
});

describe('a video from a link', () => {
  let file: FilePlayer, video: FakeVideo;
  const shown = (): string => { vi.advanceTimersByTime(80); return (file.el as unknown as FakeElement).children.slice(1).map((c) => (c as FakeElement).words).join(''); };
  const english: Added = { code: 'en', name: 'English', cues: [{ a: 1, b: 2, t: 'Hello' }, { a: 2, b: 3, t: 'Goodbye' }] };
  beforeEach(() => { file = new FilePlayer('https://films.test/a.mp4', on); video = FakeVideo.all.at(-1)!; });

  it('starts in silence, and from where the room is', () => {
    expect(video.muted).toBe(true); file.reload(42);
    expect([video.src, video.currentTime, video.paused, file.position()]).toEqual(['https://films.test/a.mp4', 42, false, 42]);
  });
  it('plays, stops, jumps and changes speed when it is told to', () => {
    file.play(); expect([video.paused, file.state]).toEqual([false, 'playing']);
    file.pause(); expect([video.paused, file.state]).toEqual([true, 'paused']);
    file.seek(70); expect(video.currentTime).toBe(70);
    file.setRate(1.5); expect([video.playbackRate, video.defaultPlaybackRate]).toEqual([1.5, 1.5]);
  });
  it('is as loud as it was set, also after it was hushed', () => {
    file.setVolume(0.3); expect(video.volume).toBe(0.3);
    file.hush(true); expect(video.muted).toBe(true);
    video.volume = 1; file.hush(false); expect([video.muted, video.volume]).toEqual([false, 0.3]);
  });
  it('counts as loading while it seeks or has too little to go on', () => {
    video.seeking = true; expect(file.state).toBe('loading'); video.seeking = false;
    video.readyState = 1; expect(file.state).toBe('loading');
    video.readyState = 2; expect(file.state).toBe('paused'); file.play(); expect(file.state).toBe('loading');
    video.ended = true; expect(file.state).toBe('ended');
  });
  it('has a length once it is known, and is live when it has none', () => {
    video.duration = NaN; expect([file.long, file.live]).toEqual([0, false]);
    video.duration = Infinity; expect([file.long, file.live]).toEqual([0, true]);
    video.duration = 90; expect([file.long, file.live]).toEqual([90, false]);
  });
  it('is known to be silent only once it has played a while without a sound', () => {
    const v = video as unknown as { webkitAudioDecodedByteCount: number; played: unknown }, played = (s: number): void => { v.played = { length: s ? 1 : 0, start: () => 0, end: () => s }; };
    v.webkitAudioDecodedByteCount = 0; played(0); expect(file.audible).toBe(true);
    played(1); expect(file.audible).toBe(true); played(2); expect(file.audible).toBe(false);
    v.webkitAudioDecodedByteCount = 900; expect(file.audible).toBe(true);
  });
  it('says when it is over and when it breaks, but not when it was only put away', () => {
    video.dispatchEvent(new Event('error')); expect(failed).toEqual([]);
    file.reload(0); video.dispatchEvent(new Event('error')); expect(failed).toEqual(['That video stopped working']);
    video.dispatchEvent(new Event('ended')); expect(ended).toBe(1);
  });
  it('shows each line of added subtitles in its time, and no longer', () => {
    file.setAdded([english]); video.currentTime = 1.5; expect(shown()).toBe('');
    file.setSubtitles({ code: 'en', size: 1 }); expect(shown()).toBe('Hello');
    video.currentTime = 2; expect(shown()).toBe('Goodbye');
    video.currentTime = 3; expect(shown()).toBe('');
    video.currentTime = 1; expect(shown()).toBe('Hello');
    file.setSubtitles({ code: '', size: 1 }); expect(shown()).toBe('');
  });
  it('shows them later or earlier when they are shifted', () => {
    file.setAdded([english]); file.setSubtitles({ code: 'en', size: 1 }); video.currentTime = 2.5; expect(shown()).toBe('Goodbye');
    file.setShift(1); expect(shown()).toBe('Hello'); file.setShift(-1); expect(shown()).toBe('');
  });
  it('shows them in the size that was chosen', () => { file.setSubtitles({ code: '', size: 3 }); expect((file.el as unknown as FakeElement).children.map((c) => (c as FakeElement).dataset.size)).toContain('3'); });
  it('fetches the ones the film carries, and tries again when that fails', async () => {
    let tries = 0;
    const film = new (class extends FilePlayer {
      protected override get inside() { return [{ code: 'de', name: 'German' }]; }
      protected override async fetchCues(): Promise<unknown> { if (!tries++) throw new Error('offline'); return [{ a: 0, b: 9, t: 'Hallo' }]; }
    })('x', on);
    film.setSubtitles({ code: 'de', size: 1 }); await vi.advanceTimersByTimeAsync(2900); expect(tries).toBe(1);
    await vi.advanceTimersByTimeAsync(300); expect(tries).toBe(2);
    expect((film.el as unknown as FakeElement).words).toContain('Hallo');
  });
  it('shows subtitles that were asked for before they came', () => {
    file.setSubtitles({ code: 'en', size: 1 }); video.currentTime = 1.5; expect(shown()).toBe('');
    file.setAdded([english]); expect(shown()).toBe('Hello');
  });
  it('leaves nothing running when it is put away', () => {
    file.reload(0); file.dispose();
    expect([video.src, video.loads, vi.getTimerCount(), (file.el as unknown as FakeElement).removed]).toEqual(['', 1, 0, true]);
  });
});
