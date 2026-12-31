import { LAYER, reflectedOnly } from '../render/layers';
import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshPhysicalMaterial, SkinnedMesh, Vector3 } from 'three';
import type { Materials } from '../render/materials/library';
import type { Quality } from '../render/quality';
import { Animator, type Motion } from './animator';
import { damp } from '../core/math';
import { buildCharacter, type BuiltCharacter } from './body';
import { bends, BUTTON, creaseData, garmentMesh, isCloth, liningColor, setBend, type Bend } from './clothes';
import { buildFace } from './face';
import { furMeshes, type Coat } from './fur';
import { mergeRigid, over, reachOf, standIn } from './merge';
import { radiusOf } from './gesture';
import { Rig } from './rig';
import { measureTail } from './tail';
import type { CharacterSpec } from './spec';
import { SILVER } from './tailoring/wear';
import { throwerOf, type Thrower } from './hands';
import { Holder } from './holding';
import { browOf, headless } from './own';
import { puttingOn } from './worn';

const UP = new Vector3(0, 1, 0);
const FAR = 3;
export const EYES = 0.17;

function nobody(): BuiltCharacter {
  const speck = (): BufferGeometry => {
    const g = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(3 * size), size));
    return g.setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1));
  };
  return { skin: speck(), fur: speck(), garments: [], fabrics: [], far: { skin: new Uint32Array([0, 1, 2]), fur: new Uint32Array([0, 1, 2]), garments: [] }, buttons: [] };
}

export class Character {
  readonly group = new Group();
  readonly rig: Rig;
  readonly name: string;
  buildTime = 0;
  triangles = 0;
  readonly radius: number;
  readonly halfWidth: number;
  tailReach = 0;
  noseReach = 0;
  crown = 0;
  brow = 0;
  standBehind(top: number): void { this.holder.bench = top - this.rig.rest('chest').y; }
  get thrower(): Thrower { return throwerOf(this.spec, this.rig, this.holder.reach, EYES); }
  get handSize(): number { return this.holder.grown; }
  get height(): number { return this.rig.rest('head').y + this.crown; }
  stepped = false;
  private animator!: Animator;
  private holder!: Holder;
  private lift = 0;
  private climbed = 0;
  private pending = 0;
  private coat!: Coat;
  private detail: { mesh: SkinnedMesh; full: BufferGeometry; light: BufferGeometry }[] = [];
  private far = false;
  private creases!: Bend[];
  private flex!: Float32Array;

  readonly dressing: Generator<void>;

  static understudy(spec: CharacterSpec, mats: Materials, quality: Quality): Character {
    return new Character({ ...spec, wear: {}, paws: { ...spec.paws, claws: [] }, dress: undefined, furLength: 0 }, mats, quality, nobody());
  }

  constructor(private spec: CharacterSpec, mats: Materials, quality: Quality, built?: BuiltCharacter, unhurried = false) {
    this.name = spec.name;
    this.rig = new Rig(spec.bones);
    this.group.add(this.rig.root);
    this.halfWidth = this.rig.rest('armL').x * 1.42;
    this.radius = radiusOf(this.rig);
    this.dressing = this.dressUp(mats, quality, built ?? buildCharacter(spec, this.rig, quality.bodyCell));
    if (!unhurried) while (!this.dressing.next().done);
  }

  private *dressUp(mats: Materials, quality: Quality, built: BuiltCharacter): Generator<void, void> {
    const start = performance.now(), { spec } = this;
    let back = 0, front = 0;
    for (const geo of [built.skin, built.fur, ...built.garments]) {
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z < -back) back = -z; if (z > front) front = z; }
    }
    this.tailReach = back + spec.furLength;
    this.noseReach = front + spec.furLength;
    const shells = spec.furLength > 0 ? quality.furShells : 0;
    const coat = furMeshes(built.skin, built.fur, over(built.fur, built.far.fur), this.rig.skeleton, shells, spec.furLength, spec.scales);
    this.group.add(...coat.meshes);
    this.coat = coat;
    this.creases = bends(this.rig);
    this.flex = creaseData(this.creases);
    const lightSkin = over(built.skin, built.far.skin), lightCloth = built.garments.map((geo, i) => over(geo, built.far.garments[i]));
    this.detail.push({ mesh: coat.meshes[0], full: built.skin, light: lightSkin });
    built.garments.forEach((full, i) => {
      const mesh = garmentMesh(full, built.fabrics[i], mats, this.rig.skeleton, this.flex);
      this.group.add(mesh);
      this.detail.push({ mesh, full, light: lightCloth[i] });
    });
    yield;
    const looks = new Map<number, MeshPhysicalMaterial>();
    for (const b of built.buttons) {
      let look = looks.get(b.color);
      if (!look) looks.set(b.color, (look = new MeshPhysicalMaterial({ color: b.color, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3, ...(b.color === SILVER && { metalness: 1, envMapIntensity: 3 }) })));
      const rest = this.rig.rest(b.bone), button = new Mesh(BUTTON, look);
      button.position.set(b.at[0] - rest.x, b.at[1] - rest.y, b.at[2] - rest.z);
      button.quaternion.setFromUnitVectors(UP, new Vector3(...b.out));
      button.scale.setScalar(b.size);
      this.rig.bone(b.bone).add(button);
    }
    spec.dress?.(this.rig, mats);
    yield;
    yield* puttingOn(this.rig, spec);
    yield;
    this.group.updateMatrixWorld(true);
    this.crown = new Box3().setFromObject(this.group).max.y - this.group.position.y - this.rig.rest('head').y;
    yield;
    const face = buildFace(spec, this.rig), { meshes, solid } = mergeRigid(this.rig);
    yield;
    const cloth = lightCloth.map((geometry, i) => ({ geometry, color: liningColor(built.fabrics[i]), lined: isCloth(built.fabrics[i]) }));
    const { lining, whole } = standIn(this.rig, cloth.filter((c) => c.lined), [...cloth.filter((c) => !c.lined), { geometry: lightSkin }, ...solid]);
    this.group.add(...meshes, lining, whole);
    yield;
    const reach = reachOf(whole.geometry);
    for (const o of this.group.children) if (o instanceof SkinnedMesh) o.boundingSphere = reach;
    face.setBlink(0);
    this.brow = browOf(this.rig, [built.skin, ...built.garments]);
    this.holder = new Holder(spec, this.rig, this.group, mats, this.brow);
    this.holder.onItem = () => { if (this.unseen) reflectedOnly(this.group, true); };
    this.animator = new Animator(this.rig, spec, face, measureTail(spec, [built.skin, ...built.garments]), this.tailReach, this.holder);
    const tris = (g: { index: { count: number } | null }): number => (g.index ? g.index.count / 3 : 0);
    this.triangles = tris(built.skin) + tris(built.fur) * shells + built.garments.reduce((n, g) => n + tris(g), 0);
    this.buildTime = performance.now() - start;
  }

  listen(to: { clap(): void; laugh(on: boolean): void }): void {
    this.animator.onClap = () => to.clap();
    this.animator.onLaugh = (on) => to.laugh(on);
  }

  update(dt: number, motion: Motion): void {
    const lift = motion.seated && motion.seat ? motion.seat.y + this.spec.seatRise - this.rig.rest('thighL').y : 0;
    this.lift += (lift - this.lift) * damp(7, dt);
    if (!this.stepped) this.animator.update(dt, motion, this.group);
    else {
      this.pending += dt;
      if (this.pending >= 1 / 12) { this.animator.update(this.pending, motion, this.group); this.pending = 0; }
    }
    this.spec.pose?.(this.rig, dt, motion);
    this.climbed += (this.animator.raised - this.climbed) * damp(5, dt);
    this.holder.settle();
    this.creases.forEach((c, i) => {
      const bent = 2 * Math.acos(Math.min(1, Math.abs(this.rig.bone(c.bone).quaternion.w)));
      setBend(this.flex, i, Math.min(1, bent / 1.3));
    });
  }

  leaveCard(): void {
    for (const { full, light } of this.detail) { full.dispose(); light.dispose(); }
    for (const o of this.own?.bodies ?? []) o.geometry.dispose();
    this.group.traverse((o) => { if (o instanceof Mesh && o.geometry !== BUTTON) (o.geometry as BufferGeometry).dispose(); });
  }

  dispose(): void {
    this.group.removeFromParent();
    this.leaveCard();
    this.rig.skeleton.dispose();
  }

  setDistance(metres: number): void {
    const far = metres > FAR;
    if (far === this.far) return;
    this.far = far;
    this.animator.plainCape = far;
    this.coat.thin(far);
    for (const { mesh, full, light } of this.detail) mesh.geometry = far ? light : full;
  }

  private unseen = false;
  private own: ReturnType<typeof headless> | null = null;
  setOwnEyes(on: boolean, body = true): void {
    const shown = on && body;
    this.holder.raised = shown;
    const hidden = on && !body;
    if (hidden !== this.unseen) { this.unseen = hidden; reflectedOnly(this.group, hidden); }
    if (shown) this.own ??= headless(this.group, this.rig);
    for (const o of this.own?.bodies ?? []) if (shown !== (o.parent !== null)) { if (shown) this.group.add(o); else o.removeFromParent(); }
    if (this.own && !hidden) for (const o of this.own.whole) if (o.layers.isEnabled(LAYER.REFLECTED) !== shown) { o.layers.toggle(LAYER.SOLID); o.layers.toggle(LAYER.REFLECTED); }
  }

  place(x: number, z: number, yaw: number, y = 0): void {
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, yaw, 0);
  }

  eyes(out: Vector3): Vector3 {
    this.group.updateWorldMatrix(true, false);
    const head = this.rig.bone('head');
    head.updateWorldMatrix(true, false);
    return out.set(0, 0.17, 0.04).applyMatrix4(head.matrixWorld);
  }

  clear(from: Vector3): void {
    const { x, z } = this.group.position, yaw = this.group.rotation.y, short = this.brow + 0.02 - (from.x - x) * Math.sin(yaw) - (from.z - z) * Math.cos(yaw);
    if (short > 0) { from.x += Math.sin(yaw) * short; from.z += Math.cos(yaw) * short; }
  }

  anchor(out: Vector3): Vector3 {
    return out.set(this.group.position.x, this.group.position.y + this.rig.rest('head').y + EYES + this.lift + this.climbed, this.group.position.z);
  }
}
