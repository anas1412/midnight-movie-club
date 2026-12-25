import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings } from '../src/core/settings';

const kept = (settings: object): void => { vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(settings) }); };
afterEach(() => { vi.unstubAllGlobals(); });

describe('the loudness of the house', () => {
  it('begins at 30%, also for whoever has it kept from when it began at 70%', () => {
    kept({ volume: 0.5, house: 0.7 });
    expect(loadSettings()).toMatchObject({ volume: 0.5, houseSounds: 0.3 });
    expect(loadSettings()).not.toHaveProperty('house');
  });
  it('stays where it is set after that', () => {
    kept({ houseSounds: 0.7 });
    expect(loadSettings().houseSounds).toBe(0.7);
  });
});
