import { BoxGeometry, DataTexture, Group, Matrix4, Mesh, MeshStandardMaterial, PointLight, SphereGeometry, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Character } from '../src/characters/character';
import { weavesIn } from '../src/characters/clothes';
import { dressed } from '../src/characters/wardrobe';
import { Builder } from '../src/core/builder';
import { atOnce, slowly } from '../src/core/slowly';
import { Breather, bySurface, Chores, drawnOut, handfuls, putAway, reveal, Settled } from '../src/render/behind';
import { roundedBox } from '../src/render/geometry';
import { LAYER } from '../src/render/layers';
import { prepareAway, prepareRoom } from '../src/render/lightmap';
import { lightWork } from '../src/render/light-work';
import { createMaterials } from '../src/render/materials/library';
import { castAsOne, castersIn, mergeSlowly, mergeStatic } from '../src/render/merge';
import { quality } from '../src/render/quality';
import { painted, type Baked } from '../src/render/textures/bake';
import { weld } from '../src/render/weld';
import { FakeElement, fakePage } from './fake-page';

const numbers = (g: BufferGeometry): Record<string, number[]> => Object.fromEntries([...Object.entries(g.attributes).map(([name, a]) => [name, [...a.array]]), ['index', [...(g.index?.array ?? [])]]]);
const soon = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
const picture = (shade: number): Baked => ({ size: 2, colour: new Uint8Array(16).fill(shade), normal: new Uint8Array(16), rough: new Uint8Array(16) });

function furnished(): Group {
  const room = new Group(), wood = new MeshStandardMaterial(), brass = new MeshStandardMaterial();
  room.position.set(1, 2, 3);
  for (let i = 0; i < 6; i++) {
    const m = new Mesh(i % 2 ? new BoxGeometry(1, 0.4, 0.3 + i / 10) : new SphereGeometry(0.4, 9, 7), i % 3 ? wood : brass);
    m.position.set(i, 0.3 * i, -i); m.rotation.set(i, 0.4, 0.2 * i); m.scale.set(1, 1 + i / 5, 0.7);
    m.castShadow = i !== 2; m.receiveShadow = true;
    room.add(m);
  }
  return room;
}

describe('the quicker ways to build the house give the very same house', () => {
  it.each([[1, 0.5, 0.3, 0.2, 0.01], [2, 1.2, 0.05, 0.4, 0.02], [4, 0.3, 0.9, 0.2, 0.09]])('a box with its edges rounded in %i steps', (steps, w, h, d, r) => {
    const own = roundedBox(w, h, d, steps, r), theirs = new RoundedBoxGeometry(w, h, d, steps, r).toNonIndexed();
    for (const name of ['position', 'normal']) expect([...own.getAttribute(name).array], name).toEqual([...theirs.getAttribute(name).array]);
  });
  it('furniture joined by material, corner by corner, whether at once or a piece at a time', () => {
    const at = furnished(), slow = furnished(), plain = furnished();
    plain.updateMatrixWorld(true);
    const byKind = new Map<string, BufferGeometry[]>(), back = new Matrix4().copy(plain.matrixWorld).invert();
    for (const m of plain.children as Mesh[]) {
      const key = `${(m.material as MeshStandardMaterial).uuid}${m.castShadow}`;
      byKind.set(key, [...(byKind.get(key) ?? []), m.geometry.toNonIndexed().applyMatrix4(m.matrixWorld.clone().premultiply(back))]);
    }
    const wanted = [...byKind.values()].map((parts) => numbers(mergeGeometries(parts)));
    mergeStatic(at); atOnce(mergeSlowly(slow));
    expect(at.children.map((m) => numbers((m as Mesh).geometry))).toEqual(wanted);
    expect(slow.children.map((m) => numbers((m as Mesh).geometry))).toEqual(wanted);
  });
  it('light laid out by the helper as the house itself lays it out, so the photographed light still fits', async () => {
    const [here, there] = [furnished(), furnished()].map((room) => { mergeStatic(room); room.updateMatrixWorld(true); return room; });
    const own = prepareRoom('hall', [here]), away = await prepareAway('hall', [there], async (job) => lightWork(structuredClone(job)));
    expect(away.atlas).toEqual(own.atlas);
    expect(away.meshes.map((m) => numbers(m.geometry))).toEqual(own.meshes.map((m) => numbers(weld(m.geometry))));
  });
  it('one shadow for the whole room, even when it is made later than it is asked for', () => {
    const now = furnished(), later = furnished();
    castAsOne(now);
    const make = castersIn(later);
    expect(later.children.some((o) => (o as Mesh).castShadow)).toBe(false);
    make();
    expect(numbers((later.children.at(-1) as Mesh).geometry)).toEqual(numbers((now.children.at(-1) as Mesh).geometry));
    expect(later.children.at(-1)!.layers.mask).toBe(1 << LAYER.STAND_IN);
  });
});

describe('pictures that come after the door is up', () => {
  it('fill the surfaces made without them, and are waited for only where they hang', async () => {
    const mats = createMaterials(), asked: string[] = [], bring: Record<string, (b: Baked) => void> = {};
    const all = mats.provide(Object.fromEntries((['brick', 'planks', 'hide'] as const).map((name) => [name, () => { asked.push(name); return new Promise<Baked>((r) => { bring[name] = r; }); }])));
    const wall = mats.brick as MeshStandardMaterial, floor = mats.floor as MeshStandardMaterial;
    expect(asked).toEqual(['brick', 'planks']);
    let up = false;
    void painted([wall.map!, wall.normalMap!]).then(() => { up = true; });
    await soon(); expect(up).toBe(false);
    const version = wall.map!.version, gone = vi.fn();
    wall.map!.addEventListener('dispose', gone);
    bring.brick(picture(7));
    await soon();
    expect([up, (wall.map as DataTexture).image.width, (wall.map as DataTexture).image.data![0], (floor.map as DataTexture).image.width]).toEqual([true, 2, 7, 1]);
    expect(wall.map!.version).toBeGreaterThan(version);
    expect(gone, 'the blank one has another size, so the card must drop it').toHaveBeenCalledOnce();
    wall.map!.onUpdate?.(wall.map!);
    expect((wall.map as DataTexture).image.data, 'the page keeps no copy').toBeNull();
    const everything = all.all();
    expect(asked).toEqual(['brick', 'planks', 'hide']);
    bring.planks(picture(1)); bring.hide(picture(3));
    await everything;
    expect((mats.leather(0xffffff) as MeshStandardMaterial).map!.image).toMatchObject({ width: 2 });
  });
  it('are called for by the clothes of the guest at the door', () => {
    expect([...weavesIn({ wear: { a: { cloth: { weave: 'flannel' }, trim: [{ weave: 'satin' }, { weave: 'gold' }] } } })].sort()).toEqual(['flannel', 'satin']);
  });
});

describe('work behind the front door', () => {
  it('is done a slice at a time, with a rest in between', async () => {
    let clock = 0, rests = 0;
    const work = function* (): Generator<void, string> { for (let i = 0; i < 10; i++) { clock += 4; yield; } return 'built'; };
    expect(await slowly(work(), async () => { rests++; }, () => clock)).toBe('built');
    expect(rests).toBe(5);
  });
  it('goes one chore a picture, in order, and a chore that is not finished comes back', async () => {
    const chores = new Chores(), did: string[] = [];
    let tries = 0;
    const first = chores.add([() => { did.push('a'); }, () => { did.push('b'); return ++tries > 1; }]).then(() => did.push('first')), second = chores.add([() => { did.push('c'); }]);
    chores.one(); expect(did).toEqual(['a']);
    chores.one(); chores.one(); await first;
    chores.one(); await second;
    expect(did).toEqual(['a', 'b', 'b', 'first', 'c']);
    expect(chores.busy).toBe(false);
    await chores.add([]);
  });
  it('that goes wrong tells who asked for it, and neither stops the picture nor the next chore', async () => {
    const chores = new Chores(), wrong = chores.add([() => { throw new Error('torn'); }, () => {}]), next = chores.add([() => {}]);
    wrong.catch(() => {});
    expect(() => chores.one()).not.toThrow();
    await expect(wrong).rejects.toThrow('torn');
    chores.one();
    await next;
  });
  it('leaves a slow card room to breathe, and never holds a quick one back', async () => {
    const card = new Breather();
    const drew = async (at: number, took: number): Promise<void> => { card.drew(at, Promise.resolve(), () => at + took); await soon(); };
    await drew(0, 8);
    expect(card.rests(9)).toBe(false);
    for (const at of [1000, 3000]) { await drew(at, 500); expect(card.rests(at + 501), 'one slow picture is no reason to stand still').toBe(false); }
    await drew(5000, 200);
    expect([card.rests(6100), card.rests(6201)]).toEqual([true, false]);
    await drew(7000, 90000);
    expect([card.rests(97900), card.rests(98001)], 'never still for more than a second').toEqual([true, false]);
    await drew(102000, 8); await drew(103000, 500);
    expect(card.rests(103501)).toBe(false);
  });
  it('knows when a card without WebGPU has finished a picture, so the street rests there too', async () => {
    const answers = [1, 1, 2], turns: (() => void)[] = [];
    let kept = 1, done = false;
    const gl = { SYNC_GPU_COMMANDS_COMPLETE: 9, TIMEOUT_EXPIRED: 1, fenceSync: () => ({}), flush: () => undefined, clientWaitSync: () => answers.shift(), deleteSync: () => { kept--; } } as unknown as WebGL2RenderingContext;
    void drawnOut(gl, (again) => turns.push(again)).then(() => { done = true; });
    for (const wanted of [false, false, true]) { turns.shift()!(); await soon(); expect(done).toBe(wanted); }
    expect([kept, turns.length]).toEqual([0, 0]);
    await drawnOut({ fenceSync: () => null } as unknown as WebGL2RenderingContext, () => undefined);
  });
  it('never piles up pictures on a card that is still busy, and remembers the longest wait', async () => {
    const card = new Breather(), finish: (() => void)[] = [];
    let clock = 0;
    const draw = (): void => card.drew(clock, new Promise((r) => { finish.push(r); }), () => clock);
    draw(); expect(card.rests(1)).toBe(false);
    clock = 10; draw(); expect(card.rests(11)).toBe(true);
    clock = 600; finish[0](); await soon();
    expect([card.rests(601), card.longest]).toEqual([false, 600]);
  });
  it('opens the curtain only once the card has drawn the street and keeps up', () => {
    const ready = (...took: number[]): boolean[] => { const eyes = new Settled(); return took.map((ms) => { eyes.saw(ms); return eyes.ready; }); };
    expect(ready(4000, 9, 8)).toEqual([false, false, true]);
    expect(ready(6000, 2000, 700, 500)).toEqual([false, false, false, true]);
    expect(ready(...Array.from({ length: 12 }, (_, i) => 100000 / 2 ** i)).indexOf(true)).toBe(11);
  });
  it('prepares every surface once, a few at a time, and more at a time when the card is quick', async () => {
    const scene = new Group(), woods = Array.from({ length: 8 }, () => new MeshStandardMaterial());
    for (const wood of [...woods, ...woods]) scene.add(new Mesh(new BoxGeometry(), wood));
    const run = async (took: number): Promise<number[]> => {
      let clock = 0;
      const seen: number[] = [], done = new Set<unknown>();
      await bySurface(scene, async (some) => {
        const back = some(), shown = new Set((scene.children as Mesh[]).filter((m) => m.layers.mask).map((m) => m.material));
        back();
        shown.forEach((m) => { expect(done.has(m)).toBe(false); done.add(m); });
        seen.push(shown.size); clock += took;
      }, () => clock);
      expect(done.size).toBe(8);
      return seen;
    };
    expect(await run(5)).toEqual([1, 2, 4, 1]);
    expect(await run(500)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(scene.children.every((m) => m.layers.mask === 1)).toBe(true);
  });
  it('draws what is hidden to get it ready, and puts it all back as it was', () => {
    const scene = new Group(), hidden = new Mesh(), lamp = new PointLight(), mirror = new Mesh();
    hidden.visible = lamp.visible = mirror.visible = false; mirror.userData.drawsAScene = true;
    scene.add(hidden, lamp, mirror);
    const hide = reveal([scene]);
    expect([hidden.visible, hidden.frustumCulled, lamp.visible, mirror.visible]).toEqual([true, false, false, false]);
    hide();
    expect([hidden.visible, hidden.frustumCulled]).toEqual([false, true]);
  });
  it('stays out of the picture of the door, yet every lamp stays lit, or each surface would be prepared again', () => {
    const screen = new Group(), cloth = new Mesh(), beam = new PointLight(), chair = new Mesh(), away = new Mesh();
    away.visible = false; screen.add(cloth, beam);
    const back = putAway([screen, chair, away]);
    expect([screen.visible, cloth.visible, beam.visible, chair.visible]).toEqual([true, false, true, false]);
    back();
    expect([cloth.visible, chair.visible, away.visible]).toEqual([true, true, false]);
  });
  it('shows everything once, a handful at a time', () => {
    const scene = new Group(), many = Array.from({ length: 5 }, () => new Mesh());
    scene.add(...many);
    const seen = handfuls(scene, 2).map((some) => { const back = some(), on = many.map((m, i) => (m.layers.mask ? i : -1)).filter((i) => i >= 0); back(); return on; });
    expect(seen).toEqual([[0, 1], [2, 3], [4]]);
    expect(many.every((m) => m.layers.mask === 1)).toBe(true);
  });
});

describe('the helpers that build', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('lay out the light before the other guests are made, one job each, and go home when all is done', async () => {
    const handed: Transferable[] = [], sent: string[][] = [[], []], workers: { onmessage: (e: unknown) => void; n: number; job?: { id: number; kind: string } }[] = [];
    vi.stubGlobal('navigator', { hardwareConcurrency: 3 });
    vi.stubGlobal('Worker', class { onmessage = (): void => {}; n = workers.push(this as never) - 1; job?: { id: number; kind: string }; postMessage(job: { id: number; kind: string; name?: string } | 'close', hands?: Transferable[]) { if (hands?.length) handed.push(...hands); sent[this.n].push(typeof job === 'string' ? job : job.name ?? job.kind); if (typeof job !== 'string') this.job = job; } });
    const finish = (n: number): void => workers[n].onmessage({ data: { id: workers[n].job!.id, kind: workers[n].job!.kind, baked: 'cloth', done: 'light' } });
    const builder = new Builder(), brick = builder.texture('brick');
    void builder.texture('planks'); void builder.texture('hide');
    const wall = new Float32Array(9), light = builder.light({ shapes: [], density: 1, sides: [{ position: { array: wall, itemSize: 3 } }, { position: { array: wall, itemSize: 3 } }] });
    expect(sent).toEqual([['brick'], ['planks']]);
    finish(0);
    expect(await brick).toBe('cloth');
    expect(sent[0]).toEqual(['brick', 'light']);
    expect(handed, 'the shapes are handed over, not copied, and each once').toEqual([wall.buffer]);
    builder.close();
    finish(0); expect(await light).toBe('light');
    finish(1); finish(0);
    expect(sent).toEqual([['brick', 'light', 'hide', 'close'], ['planks', 'close']]);
  });
});

describe('knocking before the house is ready', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('says that the door is being unlocked, until it is', async () => {
    fakePage();
    vi.stubGlobal('document', { createElement: (tag: string) => Object.assign(new FakeElement(tag), { style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, appendChild(this: FakeElement, child: unknown) { this.children.push(child); return child; } }) });
    const { Arrival } = await import('../src/ui/arrival'), nothing = (): void => {}, parent = document.createElement('div');
    const arrival = new Arrival(parent, nothing, '', { turn: nothing, name: nothing, write: nothing, done: nothing, nick: nothing });
    const words = (e: unknown): string[] => { const { textContent, children } = e as FakeElement; return [textContent, ...(children ?? []).flatMap(words)].filter(Boolean); };
    expect(words(parent)).toContain('Step inside');
    arrival.setOpening(true);
    expect(words(parent)).toContain('The door is being unlocked');
    arrival.setOpening(false);
    expect(words(parent)).toContain('Step inside');
  });
});

describe('what the browser kept from the last visit', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('is not waited for when the browser is slow to open it, and the new work is kept as it was made', async () => {
    const asked: { onsuccess?: () => void; result?: unknown }[] = [], put: [unknown, string][] = [];
    vi.stubGlobal('indexedDB', { open: () => { const req = {}; asked.push(req); return req; } });
    const { keep, recall, written } = await import('../src/core/store');
    expect(await recall('v2', 'guest:1')).toBeUndefined();
    const from = performance.now();
    expect(await recall('v2', 'guest:2')).toBeUndefined();
    expect(performance.now() - from).toBeLessThan(100);
    const made = new Uint8Array([1, 2, 3]);
    keep('v2', 'guest:1', made);
    made.fill(0);
    const keys: { onsuccess?: () => void; result: string[] } = { result: [] };
    asked[0].result = { transaction: () => { const tx: { oncomplete?: () => void; objectStore: () => unknown } = { objectStore: () => ({ getAllKeys: () => keys, openKeyCursor: () => ({}), put: (value: unknown, key: string) => { put.push([value, key]); setTimeout(() => tx.oncomplete?.(), 0); } }) }; return tx; } };
    asked[0].onsuccess!(); keys.onsuccess!();
    await written();
    expect(put).toEqual([[new Uint8Array([1, 2, 3]), 'v2|guest:1']]);
  });
});

describe('guests who are still on their way', () => {
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === 'data' ? new Uint8ClampedArray(4 << 20) : k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeEach(() => { vi.stubGlobal('document', { createElement: () => ink }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('are held by an empty stand-in of the right name, with nothing to see', () => {
    const spec = dressed(1, [0, 0, 0, 0, 0]), standIn = Character.understudy(spec, createMaterials(), quality);
    let corners = 0;
    standIn.group.traverse((o) => { const m = o as SkinnedMesh; if (m.isMesh) corners = Math.max(corners, m.geometry.getAttribute('position').count); });
    expect(standIn.name).toBe(CAST[1]().name);
    expect(corners).toBeLessThan(2500);
    standIn.dispose();
  });
  it('are the same guest when dressed a little at a time', { timeout: 40000 }, () => {
    const spec = dressed(1, [0, 0, 0, 0, 0]), mats = createMaterials(), whole = new Character(spec, mats, quality), slow = new Character(spec, mats, quality, undefined, true);
    let steps = 0;
    while (!slow.dressing.next().done) steps++;
    expect(steps).toBeGreaterThan(5);
    const look = (c: Character): unknown[] => { const out: unknown[] = []; c.group.updateMatrixWorld(true); c.group.traverse((o) => { const m = o as Mesh; out.push([o.type, m.isMesh ? m.geometry.getAttribute('position').count : 0, new Vector3().setFromMatrixPosition(o.matrixWorld).toArray().map((v) => v.toFixed(4)).join()]); }); return out; };
    expect(look(slow)).toEqual(look(whole));
    expect([slow.tailReach, slow.crown, slow.brow, slow.noseReach]).toEqual([whole.tailReach, whole.crown, whole.brow, whole.noseReach]);
  });
});
