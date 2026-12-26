import { reflectedOnly } from '../render/layers';
import { Box3, Group, Mesh, MeshPhysicalMaterial, SkinnedMesh, Vector3, type BufferGeometry } from 'three';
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
import { Holder } from './holding';
import { putOn } from './worn';

const UP = new Vector3(0, 1, 0);
/** How far away, in metres, a guest is drawn with less detail. */
const FAR = 3;

/** One guest: skeleton, skin, fur, clothes and the animation that drives them. */
export class Character {
  readonly group = new Group();
  readonly rig: Rig;
  readonly name: string;
  /** Milliseconds spent building the guest on this thread (the meshing may have been done in a worker). */
  readonly buildTime: number;
  readonly triangles: number;
  /** How much floor the guest takes up: the radius others keep clear of. */
  readonly radius: number;
  /** Half the width across the shoulders and arms. */
  readonly halfWidth: number;
  /** How far the guest reaches out behind (a tail, a coat's tails), from their middle. */
  readonly tailReach: number;
  /** How far the guest reaches out in front (a snout, a beak), from their middle. */
  readonly noseReach: number;
  /** How far the top of the guest, hat and horns included, is above their head bone. */
  readonly crown: number;
  /** How tall the guest stands, hat and horns included. */
  get height(): number { return this.rig.rest('head').y + this.crown; }
  /** Pose 12 times a second, like stop motion, instead of every frame. */
  stepped = false;
  private animator: Animator;
  private holder: Holder;
  private lift = 0;
  private pending = 0;
  private coat: Coat;
  /** The skin and clothes, each in full and as it is drawn from across the room. */
  private detail: { mesh: SkinnedMesh; full: BufferGeometry; light: BufferGeometry }[] = [];
  private far = false;
  private creases: Bend[];
  /** How far each joint is bent, 0 to 1, for the creases in the cloth over it. */
  private flex: Float32Array;

  /** `built` is the body and clothes already meshed elsewhere (the loading worker); without it they are meshed here. */
  constructor(private spec: CharacterSpec, mats: Materials, quality: Quality, built?: BuiltCharacter) {
    const start = performance.now();
    this.name = spec.name;
    this.rig = new Rig(spec.bones);
    this.group.add(this.rig.root);
    this.halfWidth = this.rig.rest('armL').x * 1.42;
    this.radius = radiusOf(this.rig);
    built ??= buildCharacter(spec, this.rig, quality.bodyCell);
    // What the guest is really made of, measured on the built body and clothes: they face +z, so
    // a tail reaches toward -z and a snout or beak toward +z. Fur stands a little further out.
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
    // Buttons ride on whichever part of the body they sit over.
    const looks = new Map<number, MeshPhysicalMaterial>();
    for (const b of built.buttons) {
      let look = looks.get(b.color);
      if (!look) looks.set(b.color, (look = new MeshPhysicalMaterial({ color: b.color, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 })));
      const rest = this.rig.rest(b.bone), button = new Mesh(BUTTON, look);
      button.position.set(b.at[0] - rest.x, b.at[1] - rest.y, b.at[2] - rest.z);
      button.quaternion.setFromUnitVectors(UP, new Vector3(...b.out));
      button.scale.setScalar(b.size);
      this.rig.bone(b.bone).add(button);
    }
    spec.dress?.(this.rig, mats);
    putOn(this.rig, spec);
    // Measured now, in the pose the guest was built in, before anything has moved them.
    this.group.updateMatrixWorld(true);
    this.crown = new Box3().setFromObject(this.group).max.y - this.group.position.y - this.rig.rest('head').y;
    const face = buildFace(spec, this.rig), { meshes, solid } = mergeRigid(this.rig);
    const cloth = lightCloth.map((geometry, i) => ({ geometry, color: liningColor(built.fabrics[i]), lined: isCloth(built.fabrics[i]) }));
    const { lining, whole } = standIn(this.rig, cloth.filter((c) => c.lined), [...cloth.filter((c) => !c.lined), { geometry: lightSkin }, ...solid]);
    this.group.add(...meshes, lining, whole);
    const reach = reachOf(whole.geometry);
    for (const o of this.group.children) if (o instanceof SkinnedMesh) o.boundingSphere = reach;
    face.setBlink(0);
    this.holder = new Holder(spec, this.rig, this.group, mats);
    this.holder.onItem = () => { if (this.unseen) reflectedOnly(this.group, true); };
    this.animator = new Animator(this.rig, spec, face, measureTail(spec, [built.skin, ...built.garments]), this.tailReach, this.holder);
    const tris = (g: { index: { count: number } | null }): number => (g.index ? g.index.count / 3 : 0);
    this.triangles = tris(built.skin) + tris(built.fur) * shells + built.garments.reduce((n, g) => n + tris(g), 0);
    this.buildTime = performance.now() - start;
  }

  /** Tells of what can be heard of this guest: hands as they clap, and a laugh as it begins and as it is over. */
  listen(to: { clap(): void; laugh(on: boolean): void }): void {
    this.animator.onClap = () => to.clap();
    this.animator.onLaugh = (on) => to.laugh(on);
  }

  update(dt: number, motion: Motion): void {
    const lift = motion.seated && motion.seat ? motion.seat.y + this.spec.seatRise - this.rig.rest('thighL').y : 0;
    this.lift += (lift - this.lift) * damp(7, dt);
    if (!this.stepped) this.animator.update(dt, motion);
    else {
      this.pending += dt;
      if (this.pending >= 1 / 12) { this.animator.update(this.pending, motion); this.pending = 0; }
    }
    this.holder.settle();
    this.creases.forEach((c, i) => {
      const bent = 2 * Math.acos(Math.min(1, Math.abs(this.rig.bone(c.bone).quaternion.w)));
      setBend(this.flex, i, Math.min(1, bent / 1.3));
    });
  }

  /** Lets go of everything made for this guest alone; what others are drawn with too is left. */
  dispose(): void {
    this.group.removeFromParent();
    for (const { full, light } of this.detail) { full.dispose(); light.dispose(); }
    this.group.traverse((o) => { if (o instanceof Mesh && o.geometry !== BUTTON) (o.geometry as BufferGeometry).dispose(); });
    this.rig.skeleton.dispose();
  }

  /** Far from the camera the guest is drawn with fewer triangles and half the fur's layers: it looks the same and costs far less. */
  setDistance(metres: number): void {
    const far = metres > FAR;
    if (far === this.far) return;
    this.far = far;
    this.coat.thin(far);
    for (const { mesh, full, light } of this.detail) mesh.geometry = far ? light : full;
  }

  private unseen = false;
  /** While the camera is at this guest's own eyes, only the mirror shows them. */
  setOwnEyes(on: boolean): void {
    if (on === this.unseen) return;
    this.unseen = on;
    reflectedOnly(this.group, on);
  }

  /** Stands the guest at (x, z) on a floor `y` high, turned to `yaw`. */
  place(x: number, z: number, yaw: number, y = 0): void {
    this.group.position.set(x, y, z);
    // All three: a turn past a quarter can be written with the other two at half a turn, and then this one alone would mean the mirrored way.
    this.group.rotation.set(0, yaw, 0);
  }

  /** World position of the eyes. */
  eyes(out: Vector3): Vector3 {
    this.group.updateWorldMatrix(true, false);
    const head = this.rig.bone('head');
    head.updateWorldMatrix(true, false);
    return out.set(0, 0.17, 0.04).applyMatrix4(head.matrixWorld);
  }

  /**
   * Where the camera orbits: eye height over the guest's feet, eased down when they sit.
   * It is worked out from where the guest stands and not from the head bone, so no glance,
   * breath or step of the puppet can move the camera.
   */
  anchor(out: Vector3): Vector3 {
    return out.set(this.group.position.x, this.group.position.y + this.rig.rest('head').y + 0.17 + this.lift, this.group.position.z);
  }
}
