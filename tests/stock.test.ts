import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { BuildResult } from '../src/core/builder';
import { PIECES } from '../src/characters/pieces';
import { CAST } from '../src/characters/cast';
import { unpackCharacter } from '../src/characters/transfer';
import { stockSpec, type StockName } from '../src/characters/stock';

const CELL = 0.05, said: BuildResult[] = [], scope = { postMessage: (m: BuildResult) => { said.push(m); }, onmessage: null as ((e: { data: unknown }) => void) | null, close: () => {} };
beforeAll(() => { vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f)); vi.stubGlobal('Worker', undefined); });
afterAll(() => { vi.unstubAllGlobals(); });

it('keeps the shopkeeper out of the cast: nobody can play her', () => {
  expect(CAST.map((make) => make().name)).not.toContain(stockSpec('keeper').name); expect(stockSpec('keeper').name).toBe('Spider');
});
it('hangs up every piece without shoes, gloves or claws, and the gown with its pearls', () => {
  for (const { id, wear } of PIECES) { const s = stockSpec(id); expect(s.wear.shoes ?? s.wear.gloves, id).toBeUndefined(); expect(s.paws.claws).toEqual([]); expect(!!s.wear.skirt).toBe(!!wear.skirt); expect(!!s.wear.cape).toBe(!!wear.cape); expect(!!s.wear.beads).toBe(!!wear.beads); }
});
it('is sewn the same on the side as on the page', async () => {
  vi.stubGlobal('self', scope);
  const { Builder } = await import('../src/core/builder');
  await import('../src/core/builder.worker');
  const builder = new Builder(1), jobs: StockName[] = ['keeper', 'golden-reel', 'barman', 'teller'];
  for (const [id, what] of jobs.entries()) {
    const here = await builder.stock(what, CELL);
    scope.onmessage!({ data: { id, kind: 'stock', what, cell: CELL } });
    await vi.waitFor(() => expect(said).toHaveLength(id + 1), { timeout: 20000 });
    const there = said[id]; expect(there).toMatchObject({ id, kind: 'stock' });
    const built = unpackCharacter((there as Extract<BuildResult, { kind: 'stock' }>).built);
    expect(built.garments.length).toBe(here.garments.length); expect(built.garments.length).toBeGreaterThan(2);
    expect(built.skin.getAttribute('position').array).toEqual(here.skin.getAttribute('position').array);
  }
}, 40000);
