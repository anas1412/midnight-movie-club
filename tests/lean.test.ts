import { BoxGeometry, BufferAttribute, BufferGeometry, DataTexture, Group, Mesh, MeshStandardMaterial, SphereGeometry, Texture, type CanvasTexture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Character } from '../src/characters/character';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player } from '../src/player/controller';
import { castAsOne } from '../src/render/merge';
import { drawn, letGo, paintDue, paintingTime, redrawn } from '../src/render/once';
import { weld } from '../src/render/weld';

const cornersOf = (g: BufferGeometry): string[] => Array.from({ length: g.index?.count ?? g.getAttribute('position').count }, (_, i) => {
  const at = g.index ? g.index.getX(i) : i;
  return Object.keys(g.attributes).sort().map((name) => { const a = g.getAttribute(name); return Array.from({ length: a.itemSize }, (_, c) => a.getComponent(at, c)).join(); }).join('|');
});

describe('a shape stored without repeated corners', () => {
  it.each([['a box', new BoxGeometry(1, 2, 3, 2, 2, 2)], ['a ball', new SphereGeometry(1, 24, 16)]])('is the same %s, triangle by triangle, in fewer corners', (_, of) => {
    const loose = of.toNonIndexed(), before = cornersOf(loose), many = loose.getAttribute('position').count;
    expect(cornersOf(weld(loose))).toEqual(before);
    expect(loose.getAttribute('position').count).toBeLessThan(many / 2);
  });
  it('keeps corners apart that differ in anything, such as the light that falls on them', () => {
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)).setAttribute('uv1', new BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0.5]), 2));
    expect([...weld(g).index!.array]).toEqual([0, 0, 1]);
  });
  it('can be a shape that had shared corners already, and one with more corners than a small number holds', () => {
    const box = new BoxGeometry(), before = cornersOf(box);
    expect(cornersOf(weld(box))).toEqual(before);
    const n = 70000, big = new BufferGeometry().setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => i), 3));
    expect(weld(big).index!.getX(n - 1)).toBe(n - 1);
  });
  it('casts the shadow of the whole room as it stood, and leaves the furniture itself alone', () => {
    const room = new Group(), a = new Mesh(new BoxGeometry(), new MeshStandardMaterial()), b = new Mesh(new BoxGeometry().toNonIndexed(), new MeshStandardMaterial());
    a.castShadow = b.castShadow = true; b.position.x = 5; room.add(a, b);
    const kept = cornersOf(a.geometry);
    castAsOne(room);
    const whole = room.children.at(-1) as Mesh;
    whole.geometry.computeBoundingBox();
    expect([whole.geometry.boundingBox!.min.x, whole.geometry.boundingBox!.max.x]).toEqual([-0.5, 5.5]);
    expect([whole.geometry.index!.count, whole.geometry.getAttribute('position').count, a.castShadow, b.castShadow]).toEqual([72, 16, false, false]);
    expect(cornersOf(a.geometry)).toEqual(kept);
  });
});

describe('a picture is held once', () => {
  const uploaded = (t: Texture): void => { t.onUpdate?.(t); };
  beforeEach(() => { vi.stubGlobal('document', { createElement: () => { const c = { width: 0, height: 0, painted: 0, getContext: () => c }; return c; } }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  const board = (t: Texture) => t.image as unknown as { width: number; height: number; painted: number };
  const mark = (g: unknown): void => { (g as { painted: number }).painted++; };

  it('and the page lets go of its copy once the graphics card has it, and not before', () => {
    const close = vi.fn(), photo = letGo(new Texture({ close } as unknown as ImageBitmap)), made = letGo(new DataTexture(new Uint8Array(4), 1, 1));
    expect(close).not.toHaveBeenCalled(); expect((made.image as { data: unknown }).data).not.toBeNull();
    uploaded(photo); uploaded(made);
    expect(close).toHaveBeenCalledOnce(); expect((made.image as { data: unknown }).data).toBeNull();
  });
  it('and a sign is not painted until its turn comes, then handed over in full size and let go', () => {
    const paint = vi.fn(mark), signs: CanvasTexture[] = [drawn(300, 200, paint), drawn(50, 60, paint)], sizes: number[][] = [], gone = vi.fn();
    signs[0].addEventListener('dispose', gone);
    expect(paint).not.toHaveBeenCalled(); expect([board(signs[0]).width, board(signs[0]).height]).toEqual([1, 1]);
    const upload = (t: Texture): void => { sizes.push([board(t).width, board(t).height, board(t).painted]); expect(gone).toHaveBeenCalled(); uploaded(t); };
    paintDue(0.026, upload); expect(paint).toHaveBeenCalledOnce();
    paintDue(0.026, upload); paintDue(1, upload); expect(paint).toHaveBeenCalledTimes(2);
    expect(sizes).toEqual([[300, 200, 1], [50, 60, 1]]);
    expect(board(signs[0]).width).toBe(0); expect(signs[0].version).toBeGreaterThan(1);
  });
  it('except a board that is written on again, which keeps its own', () => {
    const slate = redrawn(30, 40, mark);
    expect([board(slate).width, board(slate).painted]).toEqual([30, 1]);
    uploaded(slate);
    expect(board(slate).width).toBe(30);
    const upload = vi.fn(); paintDue(Infinity, upload);
    expect(upload).not.toHaveBeenCalled();
  });
  it('and the games room is painted one sign at a time while you are at the door and walk in, not in one long pause when you get control', () => {
    const paint = vi.fn(mark), most: number[] = []; for (let i = 0; i < 44; i++) drawn(8, 8, paint);
    for (let frame = 0; frame < 90; frame++) { const before = paint.mock.calls.length; paintDue(paintingTime('title', 1 / 60), uploaded); most.push(paint.mock.calls.length - before); }
    expect(Math.max(...most)).toBe(1); expect(paint).toHaveBeenCalledTimes(44);
    expect(paintingTime('room', 1 / 60)).toBe(Infinity);
  });
  it('and nothing in the games room is still blank once you can walk about, however slow the computer', () => {
    const paint = vi.fn(mark); for (let i = 0; i < 200; i++) drawn(8, 8, paint);
    paintDue(0.1, uploaded); expect(paint).toHaveBeenCalledTimes(4);
    paintDue(Infinity, uploaded); expect(paint).toHaveBeenCalledTimes(200);
  });
});

describe('a guest who has left the house', () => {
  const guest = () => {
    const parts = () => ({ full: new BoxGeometry(), light: new BoxGeometry() }), detail = [parts()], own = new BoxGeometry(), group = new Group(), freed: BufferGeometry[] = [];
    group.add(new Mesh(detail[0].full), new Mesh(new BoxGeometry()));
    for (const g of [detail[0].full, detail[0].light, own, (group.children[1] as Mesh).geometry]) g.addEventListener('dispose', () => freed.push(g));
    const body = Object.assign(Object.create(Character.prototype) as Character, { group, detail, own: { bodies: [{ geometry: own }] }, name: 'x', radius: 0.3 });
    const p = new Player(body, {} as Input, {} as FollowCamera, [], { halfWidth: 4, halfDepth: 4, height: 3 }, [], { x: 0, z: 0, yaw: 0 });
    return { p, freed, group };
  };
  it('takes no room on the graphics card, in full, from afar or in their own eyes', () => {
    const { p, freed, group } = guest();
    p.setPresent(true); expect(freed).toHaveLength(0);
    p.setPresent(false); expect(new Set(freed).size).toBe(4);
    const g = (group.children[1] as Mesh).geometry;
    expect(g.getAttribute('position').count).toBe(24);
  });
});
