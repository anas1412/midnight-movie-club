import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contain, ScreenShare } from '../src/show/share';
import { fakePage, FakeStream, FakeTrack, type FakeVideo } from './fake-page';

let share: ScreenShare, video: FakeVideo, told: boolean[], picked: () => Promise<unknown>;
const picture = (): FakeStream => new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]);
const watch = (s: FakeStream): void => share.watch(s as unknown as MediaStream);
beforeEach(() => {
  fakePage();
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: vi.fn(() => picked()) } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  share = new ScreenShare(); video = share.video as unknown as FakeVideo; told = [];
  share.onChange = (on) => told.push(on);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('asking for a screen', () => {
  const asked = (): unknown[][] => vi.mocked(navigator.mediaDevices.getDisplayMedia).mock.calls;
  it('asks for the sound of what is shared and not of the house, and demands nothing', async () => {
    picked = () => Promise.reject(new DOMException('Permission denied by user', 'NotAllowedError'));
    expect(await share.start()).toBe('cancelled');
    expect(asked()[0][0]).toMatchObject({ windowAudio: 'window', systemAudio: 'include', audio: { restrictOwnAudio: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    expect(JSON.stringify(asked()[0][0])).not.toMatch(/"(exact|min)"/);
    expect([share.active, told]).toEqual([false, []]);
  });
  it('tells a refusal by the system, and any other fault, from somebody changing their mind', async () => {
    for (const [name, text] of [['NotAllowedError', 'Permission denied by system'], ['NotReadableError', 'Stopped by user']]) {
      picked = () => Promise.reject(new DOMException(text, name));
      expect(await share.start()).toEqual({ failed: `${name}: ${text}` });
    }
  });
  it('says so when the browser cannot share at all', async () => {
    vi.stubGlobal('navigator', {});
    expect(ScreenShare.supported).toBe(false);
    expect(await share.start()).toEqual({ failed: 'this browser cannot share a screen' });
  });
  it('is not done twice while one\'s own screen is up, but is while somebody else\'s is', async () => {
    const mine = picture(); picked = async () => mine;
    watch(picture());
    expect([await share.start(), share.own, share.source]).toEqual(['shared', true, mine]);
    expect([await share.start(), asked().length]).toEqual(['shared', 1]);
  });
});

describe('the picture', () => {
  it('of one\'s own screen plays without its sound, which is in the room already', async () => {
    const mine = picture(); picked = async () => mine;
    expect(await share.start()).toBe('shared');
    expect([video.srcObject, video.paused, video.muted, share.active, share.own, told]).toEqual([mine, false, true, true, true, [true]]);
  });
  it('of somebody else plays with its sound', () => {
    const theirs = picture(); watch(theirs);
    expect([video.srcObject, video.paused, video.muted, share.source, share.own, told]).toEqual([theirs, false, false, theirs, false, [true]]);
  });
  it('gives way to the next one, and says that it went', () => {
    const next = picture(); watch(picture()); watch(next);
    expect([video.srcObject, told]).toEqual([next, [true, false, true]]);
  });
  it('is as loud as was set before it came, and as is set while it plays', () => {
    share.setSound(0.4, false); video.volume = 1; watch(picture()); expect(video.volume).toBe(0.4);
    share.setSound(0.7, false); expect(video.volume).toBe(0.7);
    share.setSound(0.7, true); expect(video.volume).toBe(0);
  });
  it('is started again only when it has stopped by itself', () => {
    const play = vi.spyOn(video, 'play');
    share.resume(); expect(play).not.toHaveBeenCalled();
    watch(picture()); share.resume(); expect(play).toHaveBeenCalledTimes(1);
    video.paused = true; share.resume(); expect([play.mock.calls.length, video.paused]).toEqual([2, false]);
  });
  it('has the shape of what is shown, and none before anything is', () => {
    expect(share.aspect).toBe(0);
    video.videoWidth = 1920; video.videoHeight = 1080; expect(share.aspect).toBeCloseTo(16 / 9);
  });
  it('is fitted into the screen whole, with bars at the sides or above and below', () => {
    expect(contain(2, 1)).toEqual({ x: 1, y: 0.5 }); expect(contain(1, 2)).toEqual({ x: 0.5, y: 1 }); expect(contain(2, 2)).toEqual({ x: 1, y: 1 });
  });
});

describe('the end of it', () => {
  it('lets go of one\'s own screen, so that the browser stops saying it is shared', async () => {
    const mine = picture(); picked = async () => mine;
    await share.start(); share.stop();
    expect(mine.getTracks().every((t) => t.stopped)).toBe(true);
    expect([share.active, share.own, video.srcObject, told]).toEqual([false, false, null, [true, false]]);
  });
  it('leaves somebody else\'s screen running for the others', () => {
    const theirs = picture(); watch(theirs); share.stop();
    expect(theirs.getTracks().some((t) => t.stopped)).toBe(false);
    expect([share.active, video.srcObject, told]).toEqual([false, null, [true, false]]);
  });
  it('is said once, however often it is stopped', () => { watch(picture()); share.stop(); share.stop(); expect(told).toEqual([true, false]); });
  it('comes when sharing is stopped from the browser\'s own bar', async () => {
    const mine = picture(); picked = async () => mine;
    await share.start(); mine.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    expect([share.active, told]).toEqual([false, [true, false]]);
  });
  it('of a screen that was replaced does not end the one shown now', () => {
    const before = picture(), now = picture(); watch(before); watch(now);
    before.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    expect([share.active, share.source]).toEqual([true, now]);
  });
});
