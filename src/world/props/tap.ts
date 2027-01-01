import { CatmullRomCurve3, CylinderGeometry, Group, MeshStandardMaterial, SphereGeometry, Vector3, type Mesh } from 'three';
import { smoothstep } from '../../core/math';
import { add, drawn, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { COUNTERS, UP } from '../layout';
import { PALETTE } from '../prop';
import { BAR, glassware, MINI_BAR } from './bar';

type Spot = readonly [number, number, number];
export interface Tap { x: number; y: number; z: number; yaw: number }

export const SPOUT: Spot = [0, 0.2, 0.14];
export const TRAY = { top: 0.013, w: 0.16, z0: 0.06, z1: 0.215 };
export const PINT = { there: 0.5, pull: 0.8, run: 0.85, stop: 2.75, take: 3, done: 3.55 } as const;
const PIVOT: Spot = [0.118, 0.13, 0.02], LONG = 0.155, UPRIGHT = 0.1, DOWN = -0.48;

export const opened = (t: number): number => smoothstep(PINT.there, PINT.pull, t) * (1 - smoothstep(PINT.stop - 0.05, PINT.stop + 0.2, t));
export const poured = (t: number): number => smoothstep(PINT.run, PINT.stop, t) * 0.6 + 0.4 * Math.max(0, Math.min(1, (t - PINT.run) / (PINT.stop - PINT.run)));
const leans = (open: number): number => UPRIGHT + (DOWN - UPRIGHT) * open;
export const leverAt = (open: number): Spot => [PIVOT[0], PIVOT[1] + Math.sin(leans(open)) * LONG, PIVOT[2] + Math.cos(leans(open)) * LONG];

const on = (c: { x: number; z: number; yaw: number }, x: number, z: number, y: number, turn: number): Tap => ({ x: c.x + x * Math.cos(c.yaw) + z * Math.sin(c.yaw), y, z: c.z - x * Math.sin(c.yaw) + z * Math.cos(c.yaw), yaw: c.yaw + turn });
export const TAPS: { below: Tap; above: Tap } = {
  below: on(COUNTERS.below, 0.42, 0.23, BAR.h, Math.PI),
  above: on(COUNTERS.above, -0.25, 0.27, UP + MINI_BAR.h, 0),
};
export function tapAt(tap: Tap, [x, y, z]: Spot, to: Vector3): Vector3 {
  const c = Math.cos(tap.yaw), s = Math.sin(tap.yaw);
  return to.set(tap.x + x * c + z * s, tap.y + y, tap.z - x * s + z * c);
}
export function beforeTap(tap: Tap, radius: number): { x: number; z: number; yaw: number } {
  const out = MINI_BAR.d - 0.27 + 0.03 + radius;
  return { x: tap.x + out * Math.sin(tap.yaw), z: tap.z + out * Math.cos(tap.yaw), yaw: tap.yaw + Math.PI };
}

const CURVE = (points: Spot[]): CatmullRomCurve3 => new CatmullRomCurve3(points.map((p) => new Vector3(...p)));

export class BeerTap {
  readonly group = new Group();
  private lever = new Group();
  private stream: Mesh;

  constructor(mats: Materials, tap: Tap, beer: number) {
    const { brass, iron } = mats, g = this.group, white = glassware().milk, nickel = new MeshStandardMaterial({ color: 0xc9c6bd, metalness: 1, roughness: 0.2, envMapIntensity: 3 });
    g.position.set(tap.x, tap.y, tap.z); g.rotation.y = tap.yaw; g.userData.dynamic = true;
    add(g, turned([[0, 0], [0.042, 0], [0.042, 0.006], [0.037, 0.011], [0.037, 0.016], [0.029, 0.024], [0.026, 0.036], [0.025, 0.05], [0, 0.05]], 36), brass);
    add(g, turned([[0, 0.048], [0.0262, 0.048], [0.0285, 0.06], [0.0295, 0.1], [0.0285, 0.15], [0.0262, 0.168], [0, 0.168]], 36), white);
    for (const y of [0.052, 0.166]) add(g, turned([[0.02, y - 0.005], [0.0285, y - 0.003], [0.0305, y], [0.0285, y + 0.003], [0.02, y + 0.005]], 36), brass, { cast: false });
    add(g, turned([[0, 0.168], [0.025, 0.168], [0.026, 0.19], [0.026, 0.232], [0.032, 0.238], [0.034, 0.246], [0.031, 0.254], [0.026, 0.258], [0.024, 0.272], [0.015, 0.287], [0.006, 0.293], [0.005, 0.3], [0.011, 0.307], [0.0125, 0.315], [0.009, 0.324], [0, 0.327]], 36), brass);
    add(g, drawn(CURVE([[0, 0.212, 0.015], [0, 0.216, 0.06], [0, 0.222, 0.1], [0, 0.221, 0.126], [0, 0.208, 0.138], SPOUT]), new Vector3(1, 0, 0), (u) => 0.0125 - 0.0045 * u, 30, 16), brass);
    add(g, turned([[0.009, 0.05], [0.0155, 0.052], [0.0165, 0.058], [0.0155, 0.064], [0.009, 0.066]], 24).rotateX(Math.PI / 2), brass, { y: 0.217, cast: false });
    add(g, turned([[0.0058, 0], [0.0092, 0], [0.0098, 0.004], [0.0088, 0.012], [0.006, 0.014]], 20), nickel, { y: SPOUT[1] - 0.003, z: SPOUT[2], cast: false });

    const [px, py, pz] = PIVOT;
    add(g, new CylinderGeometry(0.0078, 0.0078, px - 0.012, 16).rotateZ(Math.PI / 2), brass, { x: (px + 0.012) / 2, y: py, z: pz - 0.006 });
    add(g, new SphereGeometry(0.0145, 20, 14), brass, { x: px, y: py, z: pz - 0.003 });
    this.lever.position.set(px, py, pz);
    add(this.lever, turned([[0, 0], [0.0062, 0.002], [0.005, 0.03], [0.0052, LONG - 0.05], [0.0092, LONG - 0.046], [0.0092, LONG - 0.041], [0, LONG - 0.04]], 16).rotateX(Math.PI / 2), nickel);
    add(this.lever, turned([[0, LONG - 0.042], [0.0095, LONG - 0.041], [0.0125, LONG - 0.02], [0.0135, LONG + 0.008], [0.0125, LONG + 0.03], [0.007, LONG + 0.04], [0, LONG + 0.042]], 22).rotateX(Math.PI / 2), mats.wood(PALETTE.soot, 0.95));
    g.add(this.lever);

    const { w, z0, z1, top } = TRAY, d = z1 - z0, z = (z0 + z1) / 2;
    add(g, mould(w, d, [[0, 0], [0, 0.003], [-0.003, 0.009], [-0.003, top], [-0.008, top], [-0.008, 0.006], [-w / 2, 0.006]]), brass, { z });
    for (let i = 0; i < 11; i++) add(g, rbox(0.0045, 0.003, d - 0.018, 0.0012), iron, { x: (i - 5) * 0.0132, y: top - 0.0022, z, cast: false });

    this.stream = add(g, new CylinderGeometry(0.0042, 0.003, 1, 10).translate(0, -0.5, 0), new MeshStandardMaterial({ color: beer, roughness: 0.15, envMapIntensity: 1.6 }), { x: SPOUT[0], y: SPOUT[1], z: SPOUT[2], cast: false });
    this.show(null);
  }

  show(t: number | null): void {
    this.lever.rotation.x = -leans(t === null ? 0 : opened(t));
    this.stream.visible = t !== null && t > PINT.run && t < PINT.stop;
    if (this.stream.visible) { const falls = Math.min(1, (t! - PINT.run) / 0.1); this.stream.scale.set(1, falls * (SPOUT[1] - TRAY.top - 0.016 - 0.085 * poured(t!)), 1); }
  }
}
