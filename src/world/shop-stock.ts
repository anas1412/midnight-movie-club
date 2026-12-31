import { slowly } from '../core/slowly';
import { Box3, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3, type Object3D } from 'three';
import type { BuiltCharacter } from '../characters/body';
import { HATS } from '../characters/cast/millinery';
import { Character } from '../characters/character';
import { bends, BUTTON, creaseData, garmentMesh } from '../characters/clothes';
import { PIECES, type PieceId } from '../characters/pieces';
import { Rig } from '../characters/rig';
import { stockSpec, type StockName } from '../characters/stock';
import { dressed } from '../characters/wardrobe';
import { clamp } from '../core/math';
import { add, rbox } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import type { Quality } from '../render/quality';
import { COUNTER, FORM, HATS_AT, HUNG_AT, KEEPER, NOOK_END, RAIL, SMALL } from './shop';

const CELL = 0.014, RACCOON = 3, KNOB = 0x4a2f1e, PLINTH = 0.06;

function sewn(what: PieceId, built: BuiltCharacter, mats: Materials, short: boolean): Group {
  const spec = stockSpec(what), rig = new Rig(spec.bones), out = new Group(), flex = creaseData(bends(rig));
  out.add(rig.root);
  built.garments.forEach((g, i) => {
    if (short && new Box3().setFromBufferAttribute(g.getAttribute('position') as never).max.y < 0.8) return;
    const m = garmentMesh(g, built.fabrics[i], mats, rig.skeleton, flex);
    m.frustumCulled = false;
    out.add(m);
  });
  for (const b of built.buttons) {
    const rest = rig.rest(b.bone), m = new Mesh(BUTTON, new MeshPhysicalMaterial({ color: b.color, roughness: 0.35, clearcoat: 0.6 }));
    m.position.set(b.at[0] - rest.x, b.at[1] - rest.y, b.at[2] - rest.z);
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...b.out));
    m.scale.setScalar(b.size);
    rig.bone(b.bone).add(m);
  }
  rig.bone('armL').rotation.z = -1; rig.bone('armR').rotation.z = 1;
  return out;
}

function hatFor(name: string, mats: Materials): Group {
  const spec = dressed(RACCOON), hat = HATS.find((h) => h.name === name)!.make(spec).put(new Rig(spec.bones), mats), g = new Group();
  hat.rotation.set(0, 0, 0);
  hat.removeFromParent();
  const at = new Box3().setFromObject(hat), foot = hat.position.y - at.min.y;
  hat.position.sub(at.getCenter(new Vector3())).setY(foot);
  g.add(hat);
  return g;
}

function notice(lines: readonly string[]): Mesh {
  const w = 0.2, h = 0.085, c = document.createElement('canvas'), g = c.getContext('2d')!, W = (c.width = 1000), H = (c.height = 425);
  g.fillStyle = '#e4d5b0'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#7a1a1a'; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
  g.fillStyle = '#2a150a'; g.textAlign = 'center'; g.font = 'italic 86px Georgia, "Times New Roman", serif';
  lines.forEach((l, i) => g.fillText(l, W / 2, 175 + i * 130, W * 0.88));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: t, roughness: 0.9, side: DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
}

export class ShopStock {
  readonly group = new Group();
  private keeper: Character | null = null;
  private outfits = new Map<PieceId, { shown: Group; hung: Group }>();
  private coins = new Group();
  private on: PieceId = PIECES[0].id;
  private speaking = 0;
  private time = 0;

  constructor(private mats: Materials, private quality: Quality) {
    const { group } = this, { brass } = mats, wood = mats.wood(KNOB, 0.9);
    group.position.set(NOOK_END.x, 0, NOOK_END.z);
    group.visible = false;
    group.userData.dynamic = true;
    add(group, new CylinderGeometry(0.04, 0.047, 0.1, 24), mats.felt(0xcdb891), { x: FORM.x, y: PLINTH + 1.05, z: FORM.z });
    add(group, new CylinderGeometry(0.042, 0.042, 0.012, 24), wood, { x: FORM.x, y: PLINTH + 1.105, z: FORM.z });
    add(group, new SphereGeometry(0.018, 16, 12), wood, { x: FORM.x, y: PLINTH + 1.125, z: FORM.z });
    const says = notice(['No haggling.', 'I have eight eyes on you.']);
    says.position.set(SMALL.notice.x, COUNTER.y + 0.05, SMALL.notice.z);
    says.rotation.set(0, Math.PI, 0); says.rotateX(-0.25);
    group.add(says, this.coins);
    const ledger = new Group(); ledger.position.set(SMALL.ledger.x, COUNTER.y, SMALL.ledger.z); ledger.rotation.y = Math.PI + 0.1; group.add(ledger);
    add(ledger, rbox(0.25, 0.006, 0.17, 0.002), mats.leather(0x123230), { y: 0.003 });
    for (const side of [-1, 1]) add(ledger, rbox(0.116, 0.012, 0.158, 0.004), mats.paper, { x: side * 0.0595, y: 0.011, rz: side * -0.035 });
    add(ledger, rbox(0.012, 0.0015, 0.2, 0.0005), mats.velvet(0x7a1a1a), { x: 0.004, y: 0.0185, z: 0.02, cast: false });
    [12, 9, 11, 7, 12, 5].forEach((n, i) => { for (let k = 0; k < n; k++) add(this.coins, new CylinderGeometry(0.016, 0.016, 0.0034, 28), brass, { x: SMALL.coins.x - 0.036 + (i % 3) * 0.036 + Math.sin(k * 2.1) * 0.0012, y: COUNTER.y + 0.0048 + k * 0.0036, z: SMALL.coins.z - 0.018 + Math.floor(i / 3) * 0.036 + Math.cos(k * 1.7) * 0.0012 }); });
    this.coins.visible = false;
  }

  async fill(make: (what: StockName, cell: number) => Promise<BuiltCharacter>, prepare: (newcomer: Object3D) => Promise<void> = async () => {}, rest: () => Promise<void> = async () => {}): Promise<void> {
    const { mats, group } = this, quality = { ...this.quality, bodyCell: 0.012 };
    const built = await make('keeper', quality.bodyCell), keeper = new Character(stockSpec('keeper'), mats, quality, built, true);
    await slowly(keeper.dressing, rest);
    keeper.place(KEEPER.x, KEEPER.z, KEEPER.yaw, KEEPER.y);
    keeper.group.visible = false;
    group.add(keeper.group);
    await prepare(keeper.group);
    keeper.group.visible = true;
    this.keeper = keeper;
    for (const [i, { id }] of PIECES.entries()) {
      const b = await make(id, CELL), shown = sewn(id, b, mats, false);
      await rest();
      const hung = sewn(id, b, mats, true);
      shown.position.set(FORM.x, PLINTH + 0.06, FORM.z); shown.rotation.y = Math.PI + 0.12;
      const peg = HUNG_AT[i % HUNG_AT.length];
      hung.position.set(peg.x, RAIL.y, peg.z); hung.rotation.y = Math.sign(peg.x) * (Math.PI / 2 + peg.turn);
      shown.visible = hung.visible = false;
      group.add(shown, hung);
      await prepare(shown); await prepare(hung);
      this.outfits.set(id, { shown, hung });
      this.show(this.on);
    }
    [...new Set(PIECES.map((p) => p.hat).filter(Boolean))].slice(0, HATS_AT.length).forEach((name, i) => {
      const h = hatFor(name, mats), at = HATS_AT[i];
      h.position.set(at.x, at.y + 0.002, at.z); h.rotation.y = Math.PI - 0.15;
      group.add(h);
    });
  }

  show(piece: PieceId): void {
    this.on = piece;
    for (const [id, { shown, hung }] of this.outfits) { shown.visible = id === piece; hung.visible = id !== piece; }
  }

  says(line: string): void { this.speaking = 0.6 + line.length * 0.045; }
  pays(): void { this.coins.visible = true; }

  update(dt: number, seen: boolean, eyes: Vector3): void {
    this.group.visible = seen;
    if (!seen) { this.coins.visible = false; return; }
    this.time += dt;
    this.speaking = Math.max(0, this.speaking - dt);
    const { keeper } = this;
    if (!keeper) return;
    const head = keeper.group.position.y + keeper.rig.rest('head').y, dx = eyes.x - NOOK_END.x - KEEPER.x, dz = eyes.z - NOOK_END.z - KEEPER.z, far = Math.hypot(dx, dz);
    const turn = Math.atan2(dx, dz) - KEEPER.yaw, talking = this.speaking > 0 ? 0.35 + 0.3 * Math.sin(this.time * 17) + 0.2 * Math.sin(this.time * 7.3) : 0;
    keeper.update(Math.min(dt, 0.1), { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.7, 0.7), gazePitch: clamp(Math.atan2(head + 0.12 - eyes.y, far), -0.3, 0.3), talking });
  }
}

