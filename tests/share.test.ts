import { afterEach, expect, it, vi } from 'vitest';
import { ScreenShare } from '../src/show/share';

afterEach(() => { vi.unstubAllGlobals(); });

it('asks for the sound of what is shared and not of the house, and demands nothing', async () => {
  const asked = vi.fn((_: unknown) => Promise.reject(new DOMException('Permission denied by user', 'NotAllowedError')));
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: asked } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await new ScreenShare().start()).toBe('cancelled');
  expect(asked.mock.calls[0][0]).toMatchObject({ windowAudio: 'window', systemAudio: 'include', audio: { restrictOwnAudio: true, echoCancellation: false } });
  // Either of these makes a browser refuse to share.
  expect(JSON.stringify(asked.mock.calls[0][0])).not.toMatch(/"(exact|min)"/);
});
