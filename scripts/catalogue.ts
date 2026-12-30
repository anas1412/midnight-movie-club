import { Box3, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, PerspectiveCamera, PMREMGenerator, Scene, Vector3, type Material, type Object3D } from 'three/webgpu';
import { buildCharacter } from '../src/characters/body';
import { PIECES, WARES } from '../src/characters/pieces';
import { CAST } from '../src/characters/cast';
import { onFace } from '../src/characters/cast/extras';
import { HATS } from '../src/characters/cast/millinery';
import { PICTURED } from '../src/characters/catalogue';
import { Character } from '../src/characters/character';
import { bends, BUTTON, creaseData, garmentMesh } from '../src/characters/clothes';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import type { CharacterSpec } from '../src/characters/spec';
import { SILVER, type Wear } from '../src/characters/tailoring/wear';
import { cameWith, CAME_AS, dressed, EXTRAS, nameOf, offered, outfitOf, type Look } from '../src/characters/wardrobe';
import { putOn } from '../src/characters/worn';
import { createMaterials } from '../src/render/materials/library';
import { quality } from '../src/render/quality';
import { houseReflections } from '../src/render/reflections';
import { createRenderer } from '../src/render/renderer';
import { loadWallpaper } from '../src/world/props/wallpaper';

const SIZE = 640, SMALL = 288, CELL = 0.012;
const EVERY_PIECE = WARES.map((w) => w.id);
const canvas = document.querySelector('canvas')!, renderer = createRenderer(canvas, true);
await renderer.init();
await lighterReady;
const scene = new Scene(), camera = new PerspectiveCamera(16, 1, 0.05, 60);
const PAPER = new Color(0xa58c69), DARK = new Color(0x6b5238);
scene.environment = new PMREMGenerator(renderer).fromScene(houseReflections(), 0.04).texture;
scene.environmentIntensity = 0.4;
scene.add(new HemisphereLight(0xfff0dc, 0x8a6a50, 0.6));
const lamp = (color: number, power: number, x: number, y: number, z: number): void => { const l = new DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
lamp(0xffecd2, 1.9, -3, 3, 3); lamp(0xffd8b0, 0.4, 3, 1, 3); lamp(0xc4d6ff, 1.1, 2, 3, -3);
const mats = createMaterials({ wall: await loadWallpaper('/') } as unknown as Parameters<typeof createMaterials>[0]);

const names = CAST.map((make) => make().name), who = (name: string): number => names.indexOf(name);
const only = (spec: CharacterSpec, wear: Wear): CharacterSpec => ({ ...spec, wear, paws: { ...spec.paws, claws: [] } });
const kept = (rig: Rig, bones: RegExp): Group => {
  const out = new Group();
  rig.root.updateMatrixWorld(true);
  rig.root.traverse((o) => { if (o instanceof Mesh && bones.test(o.parent!.name)) { const m = new Mesh(o.geometry, (o.material as Material).clone()); (m.material as Material).side = DoubleSide; m.applyMatrix4(o.matrixWorld); out.add(m); } });
  return out;
};

function sewn(spec: CharacterSpec, wear: Wear): Object3D {
  const s = only(spec, wear), rig = new Rig(s.bones), built = buildCharacter(s, rig, CELL), out = new Group();
  out.add(rig.root);
  const flex = creaseData(bends(rig));
  built.garments.forEach((g, i) => { const m = garmentMesh(g, built.fabrics[i], mats, rig.skeleton, flex); m.frustumCulled = false; out.add(m); });
  for (const b of built.buttons) {
    const rest = rig.rest(b.bone), m = new Mesh(BUTTON, new MeshPhysicalMaterial({ color: b.color, roughness: 0.35, clearcoat: 0.6, ...(b.color === SILVER && { metalness: 1 }) }));
    m.position.set(b.at[0] - rest.x, b.at[1] - rest.y, b.at[2] - rest.z);
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...b.out));
    m.scale.setScalar(b.size);
    rig.bone(b.bone).add(m);
  }
  return out;
}

function thing(rail: number, name: string): Object3D {
  const host = names.findIndex((_, i) => offered(i, rail, EVERY_PIECE).some((n) => n && nameOf(i, rail, n) === name)), own = names.findIndex((_, i) => cameWith(i, rail) === name);
  const i = rail === 1 ? who(/skirt|Night$/.test(name) ? 'Cat' : 'Fox') : rail === 3 && own >= 0 ? own : rail === 4 && !name.toLowerCase().includes('pearls') ? who('Fox') : host >= 0 ? host : own;
  const n = offered(i, rail, EVERY_PIECE).find((k) => (k ? nameOf(i, rail, k) : cameWith(i, rail)) === name)!, look = CAME_AS.map((_, r) => (r === rail ? n : 0)) as unknown as Look, spec = dressed(i, look), rig = new Rig(spec.bones);
  if (rail === 0) {
    const hat = HATS.find((h) => h.name === name);
    if (hat) return hat.make(dressed(who('Raccoon'))).put(rig, mats);
    spec.dress!(rig, mats);
    return new Group().add(...rig.bone('earL').children.filter((o) => o instanceof Group));
  }
  if (rail === 1) { const { gloves: _, shoes: __, ...cloth } = spec.wear; return sewn(spec, cloth); }
  if (rail === 2) { putOn(rig, only(spec, { gloves: spec.wear.gloves })); return kept(rig, /^handL$/); }
  if (rail === 3) { putOn(rig, only(spec, { shoes: spec.wear.shoes })); return kept(rig, /^(foot|shin)/); }
  const extra = EXTRAS.find((e) => e.name === name)!;
  if (extra.face) { onFace(extra.face, dressed(who('Raccoon')), rig, mats); const g = new Group(); g.add(...rig.bone('head').children); return g; }
  return sewn(spec, { ...(extra.wear as Wear), ...(spec.wear.bust && { bust: spec.wear.bust }) });
}

const VIEWS: readonly (readonly [yaw: number, pitch: number])[] = [[0.5, 0.16], [0.42, 0.06], [1.2, 0.1], [0.75, 0.45], [0.35, 0.08]];
const small = document.createElement('canvas');
small.width = small.height = SMALL;
async function photograph(what: Object3D, yaw: number, pitch: number, frame?: Box3, margin = 1.12): Promise<string> {
  scene.add(what);
  what.updateMatrixWorld(true);
  const box = frame ?? new Box3().setFromObject(what, true), mid = box.getCenter(new Vector3()), way = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new Vector3(0, 1, 0).cross(way).normalize(), up = way.clone().cross(right), half = Math.tan((camera.fov * Math.PI) / 360);
  let reach = 0;
  for (let k = 0; k < 8; k++) {
    const p = new Vector3(k & 1 ? box.min.x : box.max.x, k & 2 ? box.min.y : box.max.y, k & 4 ? box.min.z : box.max.z).sub(mid);
    reach = Math.max(reach, Math.max(Math.abs(p.dot(right)), Math.abs(p.dot(up))) / half * margin + p.dot(way));
  }
  camera.position.copy(mid).addScaledVector(way, reach);
  camera.lookAt(mid);
  camera.updateMatrixWorld();
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, true);
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  const g = small.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, SMALL, SMALL);
  what.removeFromParent();
  return small.toDataURL('image/webp', 0.84);
}

const portrait = (name: string): Promise<string> => {
  const c = new Character(dressed(who(name)), mats, { ...quality, bodyCell: 0.016, furShells: 12 }), head = c.rig.rest('head').y;
  for (let k = 0; k < 40; k++) c.update(1 / 30, { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 } as Parameters<Character['update']>[1]);
  return photograph(c.group, 0.35, 0.05, new Box3(new Vector3(-0.2, head - 0.24, -0.1), new Vector3(0.2, c.height + 0.02, 0.1)));
};

const worn = (id: string): Promise<string> => {
  const piece = PIECES.find((p) => p.id === id)!, i = who(piece.wear.skirt ? 'Cat' : 'Fox'), c = new Character(dressed(i, outfitOf(i, piece)), mats, { ...quality, bodyCell: 0.014, furShells: 12 });
  for (let k = 0; k < 40; k++) c.update(1 / 30, { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 } as Parameters<Character['update']>[1]);
  return photograph(c.group, 0.4, 0.05, new Box3(new Vector3(-0.3, 0, -0.12), new Vector3(0.3, c.height + 0.1, 0.12)), 1.04);
};

Object.assign(window, {
  jobs: [...PIECES.map((p) => `outfit-${p.id}`), ...PICTURED.map((p) => p.picture), ...names.map((n) => `guest-${n.toLowerCase()}`)],
  shoot: (picture: string): Promise<string> => {
    if (picture.startsWith('outfit-')) { scene.background = PAPER; return worn(picture.slice(7)); }
    const p = PICTURED.find((q) => q.picture === picture);
    scene.background = p?.rail === 4 ? DARK : PAPER;
    return p ? photograph(thing(p.rail, p.name), ...VIEWS[p.rail]) : portrait(names.find((n) => `guest-${n.toLowerCase()}` === picture)!);
  },
});
