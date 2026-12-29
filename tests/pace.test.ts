import { describe, expect, it } from 'vitest';
import { household, Pace } from '../server/pace.js';

describe('a pace', () => {
  it('lets so many through in its time, each on their own count, and starts again after it', () => {
    const p = new Pace(2, 1000);
    expect([p.takes('a', 0), p.takes('a', 500), p.takes('a', 999), p.takes('b', 999)]).toEqual([true, true, false, true]);
    expect([p.takes('a', 1000), p.takes('a', 1001), p.takes('a', 1002)]).toEqual([true, true, false]);
  });
  it('is a minute unless told otherwise', () => {
    const p = new Pace(1); p.takes('a', 0);
    expect(p.takes('a', 59_999)).toBe(false); expect(p.takes('a', 60_000)).toBe(true);
  });
  it('forgets those who stopped asking once there are many, and nobody who still counts', () => {
    const p = new Pace(1, 1000), held = p as unknown as { seen: Map<string, unknown> };
    for (let i = 0; i < 999; i++) p.takes(`old ${i}`, 0);
    p.takes('recent', 900); expect(held.seen.size).toBe(1000);
    p.takes('new', 1000);
    expect([...held.seen.keys()]).toEqual(['recent', 'new']); expect(p.takes('recent', 1001)).toBe(false);
  });
});

describe('a household', () => {
  it('is one address of the old kind, and one network of the new kind, however it is written', () => {
    expect(household('203.0.113.7')).toBe('203.0.113.7'); expect(household('')).toBe('');
    expect(household('2001:db8:1:2:a:b:c:d')).toBe('2001:db8:1:2');
    expect(household('2001:0DB8:1:2::9')).toBe('2001:db8:1:2');
    expect(household('2001:db8::9')).toBe('2001:db8:0:0'); expect(household('2001:db8:0:0:1:2:3:4')).toBe('2001:db8:0:0');
    expect(household('2001:db8::5:1:2:3:4')).toBe('2001:db8:0:5'); expect(household('::1')).toBe('0:0:0:0');
  });
});
