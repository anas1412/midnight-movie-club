import type { V3 } from '../sdf';
import { mirrored, type Cloth, type Pt, type SheetOptions } from './cloth';
import { capeHem, capePull } from '../cape';
import { Vector3 } from 'three';
import { line, mix, ramp, type Bolt, type Button, type Cutter, type TorsoCut } from './cutter';
import type { Fabric, Wear } from './wear';

const { PI, sin, cos, exp, abs, max, min, hypot, sqrt } = Math;
const Q = PI / 2;

export const LAYER = { shirt: 0.003, tie: 0.0082, waist: 0.0055, waistcoat: 0.0115, jacket: 0.0195 };

type Path = (q: number) => { s: number; th: number; e: number };

function strip(t: Cutter, rows: number | number[], cols: number, a: Path, b: Path, bump: (q: number, u: number) => number, width: number, length: number): Pt[][] {
  return (typeof rows === 'number' ? line(rows) : rows).map((q) => line(cols).map((u) => {
    const p = a(q), r = b(q);
    return t.lay(mix(p.s, r.s, u), mix(p.th, r.th, u), mix(p.e, r.e, u) + bump(q, u), [u * width, q * length]);
  }));
}

function paced(t: Cutter, n: number, path: Path): number[] {
  const N = 240, far = [0];
  let was: Pt | null = null;
  for (const q of line(N)) {
    const { s, th, e } = path(q), p = t.lay(s, th, e, [0, 0]);
    if (was) far.push(far[far.length - 1] + hypot(p.p[0] - was.p[0], p.p[1] - was.p[1], p.p[2] - was.p[2]) + 0.05 * hypot(p.n[0] - was.n[0], p.n[1] - was.n[1], p.n[2] - was.n[2]));
    was = p;
  }
  let i = 0;
  return line(n).map((k) => {
    const want = k * far[N];
    while (i < N - 1 && far[i + 1] < want) i++;
    return min(1, (i + (want - far[i]) / (far[i + 1] - far[i] || 1)) / N);
  });
}

const roll = (u: number, w: number, h: number): number => h * sqrt(max(0, 1 - (1 - min(1, (u * w) / 0.009)) ** 2)) * exp(-(((u * w) / 0.03) ** 2));

export function shirt(t: Cutter, w: NonNullable<Wear['shirt']>, cloth: Cloth, buttons: Button[], coat: number | null): { cut: TorsoCut; ends: number } {
  const { form, crotch, tip, under, neck, neckR } = t.fig, e = LAYER.shirt, L = t.armLength;
  const cut: TorsoCut = {
    e, hem: () => crotch + 0.03, scye: { front: 0.5, back: 0.42, tip, under }, armhole: 'seam', neckline: 'seam',
    shape: (s, th) => 0.0022 * sin(th * 9 + sin(s * 38) * 1.4) * ramp(neck - 0.03, under - 0.02, s),
  };
  const hole = t.torso(cloth, cloth, cut);
  let ends = L;
  if (w.sleeves > 0) {
    const end = L * w.sleeves - (w.cuffs === 'rolled' ? 0 : 0.004), band = 0.034;
    const cuffR = t.cuff(end);
    const full = (d: number, g: number): number => {
      const base = t.bare(d) + 0.013 + 0.007 * ramp(0.05, end - 0.05, d);
      const cuffed = w.cuffs === 'rolled' ? base : mix(base, cuffR - 0.003, ramp(end - band - 0.02, end - band + 0.002, d));
      const pleats = w.cuffs === 'rolled' ? 0 : 0.0016 * cos(g * 11) * exp(-(((d - end + band + 0.012) / 0.016) ** 2));
      return cuffed + pleats + t.crumple(d, g, end - band, 1.1) * ramp(end - band + 0.004, end - band - 0.02, d);
    };
    t.sleeve(cloth, hole, e, w.cuffs === 'rolled' ? end - 0.01 : end - band + 0.006, full, 'none');
    if (w.cuffs === 'rolled') {
      const r = (d: number, g: number): number => t.bare(end) + 0.021 + 0.005 * sqrt(max(0, 1 - ((d - end + 0.017) / 0.019) ** 2)) + 0.0012 * sin(g * 3 + d * 90);
      t.band(cloth, end - 0.034, end, r, e + 0.002);
      t.band(cloth, end - 0.026, end + 0.004, (d, g) => r(d, g) - 0.0035, e + 0.001);
      ends = end;
    } else {
      t.band(cloth, end - band, end, () => cuffR, e + 0.001);
      const q = t.round(end - band / 2, PI * 1.42, cuffR + 0.0022, 0);
      for (const b of both(q, 0.0075, 0xf3ecdc)) buttons.push(b);
      ends = end;
    }
  } else {
    ends = (coat ?? L) + 0.013;
    t.band(cloth, ends - 0.05, ends, () => t.cuff(ends), e + 0.001, ['none', 'free']);
    if (w.links !== undefined) buttons.push(...both(t.round(ends - 0.0055, PI * 1.36, t.cuff(ends) + 0.002, 0), 0.0058, w.links));
  }

  const y0 = form.level(crotch + 0.05).y, y1 = form.level(neck).y - 0.004;
  t.patch(cloth, (u, v) => [(u - 0.5) * 0.024, mix(y0, y1, v)], () => e + 0.0018, [0.024, y1 - y0], { borders: ['none', 'none', 'free', 'free'], thick: 0.0018 }, false);
  const spots = 6;
  for (let i = 0; i < spots; i++) buttons.push(t.button(0, y1 - 0.045 - ((y1 - y0 - 0.06) * i) / spots, e + 0.0034, 0.0075, 0xf3ecdc));

  const high = min(0.032, 0.022 + neckR * 0.12), open = 0.1, yTop = form.level(neck).y + high;
  const stand = strip(t, t.steps(0.3, 14), 3, (q) => ({ s: neck - 0.006, th: mix(-0.04, PI, q), e: 0.004 }), (q) => ({ s: neck + high, th: mix(-0.04, PI, q), e: 0.005 }), () => 0, high, 0.25);
  t.pair(cloth, stand, { borders: ['none', 'none', 'none', 'free'], thick: 0.002 });
  if (w.collar === 'turned') {
    const leaf = strip(t, t.steps(0.34, 18, t.cell * 0.8), 6,
      (q) => ({ s: neck + high + 0.001, th: mix(open, PI, q ** 1.15), e: 0.006 }),
      (q) => {
        const point = exp(-((q / 0.12) ** 2)), front = 1 - ramp(0.12, 0.5, q), drop = form.at(yTop - 0.036 - 0.024 * point);
        return { s: mix(neck + high - 0.036, drop, front), th: mix(open + 0.2, PI, q ** 1.15) + 0.16 * point, e: 0.0105 - 0.002 * point };
      },
      (_, u) => roll(u, 0.04, 0.0035), 0.04, 0.3);
    t.pair(cloth, leaf, { borders: ['free', 'none', 'none', 'free'], thick: 0.0024 });
  } else {
    const wing = strip(t, 6, 5,
      (q) => ({ s: neck + high + 0.001, th: mix(0.04, 0.62, q), e: 0.0055 }),
      (q) => ({ s: neck + high - 0.027 * (1 - q) - 0.001, th: mix(0.2, 0.62, q), e: 0.0055 + 0.012 * (1 - q) }),
      (_, u) => roll(u, 0.03, 0.003), 0.03, 0.05);
    t.pair(cloth, wing, { borders: ['free', 'none', 'none', 'free'], thick: 0.002 });
  }
  return { cut, ends };
}

function both(q: Pt, size: number, color: number): Button[] {
  return [q, mirrored([[q]])[0][0]].map((k) => ({ at: k.p, out: k.n, w: k.w, size, color }));
}

function opening(t: Cutter, yB: number, lap: number, yHem: number, away: number, round: number): (y: number) => number {
  const k = t.fig.form.level(t.fig.neck), xN = k.a * 0.995;
  return (y) => {
    if (y >= yB) return mix(-lap, xN, min(1, (y - yB) / (k.y - yB)) ** 0.94);
    const f = max(0, min(1, (yB - y) / (yB - yHem))), corner = max(0, min(1, (yHem + round - y) / round));
    return -lap + away * f ** 2.6 + round * 0.8 * (1 - sqrt(1 - corner * corner));
  };
}

export function waistcoat(t: Cutter, w: NonNullable<Wear['waistcoat']>, cloth: Cloth, lining: Cloth, facing: Cloth | null, buttons: Button[], evening: boolean, bolt: Bolt): TorsoCut {
  const { form, waist, hip, under, tip, neck } = t.fig, e = LAYER.waistcoat, lap = 0.011;
  const low = mix(hip, waist, evening ? 0.56 : 0.3), points = evening ? 0.012 : 0.03, yHem = form.level(low).y, yB = mix(form.level(waist).y, form.level(tip).y, w.closes);
  const cut: TorsoCut = {
    e,
    hem: (th) => low - points * exp(-(((th - 0.24) / 0.2) ** 2)) - 0.012 * ramp(1.2, 0.3, th),
    edge: opening(t, yB, lap, yHem - points - 0.006, 0.03, 0.012),
    scye: { front: 0.66, back: 0.56, tip: tip + (neck - tip) * 0.3, under: under - 0.012 }, armhole: 'free', neckline: 'free', middle: 'none',
    shape: (s) => -0.004 * ramp(under, tip, s),
  };
  t.torso(cloth, lining, cut);
  const yLow = yHem + 0.012;
  for (let i = 0; i < w.buttons.count; i++) buttons.push(t.button(0, mix(yB - 0.012, yLow, i / max(1, w.buttons.count - 1)), e + 0.0045, 0.0095, w.buttons.color));
  const a = form.level(waist).a, welt = (x: number, y: number, long: number): void =>
    t.patch(cloth, (u, v) => [x + (u - 0.5) * long, y + (v - 0.5) * 0.011 + (u - 0.5) * long * 0.16], () => e + 0.0026, [long, 0.011]);
  welt(a * 0.47, form.level(mix(low, waist, 0.75)).y, a * 0.4);
  if (yB < form.level(under).y + 0.03) welt(a * 0.5, form.level(mix(waist, under, 0.72)).y, a * 0.32);
  if (facing) shawl(t, facing, cut, yB, e, a * 0.24, 0.0, false);

  const yS = form.level(mix(low, waist, 0.72)).y, strap = a * 0.62, gold: Fabric = { weave: 'gold', color: 0xc9a24a };
  if (!evening) {
    lining.sheet(line(2).map((v) => line(24).map((u) => { const x = (2 * u - 1) * strap; return t.behind(x, yS + (v - 0.5) * 0.017 * (1 - 0.35 * abs(2 * u - 1)), e + 0.0028); })), { borders: ['free', 'free', 'free', 'free'], thick: 0.0018 });
    const q = t.behind(0.012, yS, e + 0.0052);
    t.ring(bolt(gold), q.p, new Vector3(1, 0, 0), new Vector3(0, 1, 0), q.w, 0.0088, 0.0112, 0.0011, 14);
  }
  if (w.chain) {
    const metal = bolt(gold), y0 = mix(yB - 0.012, yLow, min(1, 2 / max(1, w.buttons.count - 1))) + 0.01, y1 = form.level(mix(low, waist, 0.75)).y + 0.006;
    for (const side of w.chain === 'double' ? [-1, 1] : [1]) {
      const x1 = a * 0.47 * side, drop = 0.03;
      t.thread(metal, line(28).map((k) => t.front(mix(0.004 * side, x1, k), mix(y0, y1, k) - drop * 4 * k * (1 - k), e + 0.0052)), 0.0056, 0.0031, true);
    }
    const bar = t.front(0.002, y0, e + 0.0066);
    t.ring(metal, bar.p, new Vector3(1, 0, 0), new Vector3(0, 1, 0), bar.w, 0.0085, 0.0012, 0.0013, 8);
    const yF = y0 - 0.034, fob = t.front(0.004, yF, e + 0.0062);
    t.thread(metal, line(6).map((k) => t.front(0.004, mix(y0, yF + 0.008, k), e + 0.0056)), 0.0056, 0.0029, true);
    t.ring(metal, fob.p, new Vector3(0, 1, 0), new Vector3(1, 0, 0), fob.w, 0.006, 0.006, 0.0018, 16);
  }
  return cut;
}

function shawl(t: Cutter, c: Cloth, cut: TorsoCut, yB: number, e: number, width: number, stand: number, behind: boolean, bloom: Cloth | null = null): void {
  const { form, neck } = t.fig, yN = form.level(neck).y, turn = behind ? 0.62 : 1, edge = cut.edge!, { scye } = cut, CLEAR = 0.012;
  const least = min(neck, scye.tip + CLEAR), within = (s: number, th: number): number => {
    const f = Math.acos(1 - 2 * min(1, max(0, (s - scye.under) / (least - scye.under))));
    return min(th, Q - scye.front * sin(f) ** 0.8 - (CLEAR / form.level(s).a) * ramp(least, scye.tip - CLEAR, s));
  };
  const inner: Path = (q) => {
    if (q <= turn) { const y = mix(yB - 0.004, yN, q / turn), s = form.at(y); return { s: s + stand * ramp(0.7, 1, q / turn), th: form.round(s, edge(y)), e: e + 0.001 }; }
    return { s: neck + stand, th: mix(Q, PI, (q - turn) / (1 - turn)), e: e + 0.001 };
  };
  const outer: Path = (q) => {
    const k = min(1, q / turn), y = mix(yB - 0.004, yN, k), dx = edge(yN) - edge(yB + 1e-4), dy = yN - yB, l = hypot(dx, dy);
    const wide = width * sin(min(1, k * 1.45) * Q) ** 0.85 * (1 - 0.32 * ramp(0.72, 1, k));
    const fx = edge(y) + (dy / l) * wide, fy = y - (dx / l) * wide, fs = form.at(fy), f = { s: fs, th: form.round(fs, min(fx, form.level(fs).a * 0.985)) };
    const over = ramp(0.74, 1, k), side = { s: max(least, neck - width * 0.62), th: Q };
    if (q > turn) return { s: side.s, th: mix(Q, PI, (q - turn) / (1 - turn)), e: e + 0.004 };
    const s = mix(f.s, side.s, over);
    return { s, th: within(s, mix(f.th, side.th, over)), e: e + 0.004 };
  };
  const g = strip(t, paced(t, t.steps(0.5, 24, t.cell * 0.85), outer), 8, inner, outer, (q, u) => roll(u, width, 0.0055 * ramp(0, 0.15, q)), width, 0.45);
  t.pair(c, g, { borders: ['none', behind ? 'none' : 'seam', 'none', 'free'], thick: 0.003 });
  if (bloom) {
    const y = mix(yB, yN, 0.66), s = form.at(y);
    flower(t, bloom, edge(y) + width * 0.5, form.level(s).y, e + 0.0085);
  }
}

export function jacket(t: Cutter, w: NonNullable<Wear['jacket']>, cloth: Cloth, facing: Cloth, cuffs: Cloth | null, silk: Cloth | null, buttons: Button[], bolt: Bolt): { cut: TorsoCut; ends: number } {
  const { form, crotch, waist, hip, under, tip } = t.fig, e = LAYER.jacket, lap = w.tails ? -0.012 : w.double ? form.level(under).a * 0.32 : 0.014;
  const seam = waist - 0.012, bottom = w.long ? seam : max(0.004, crotch - (w.tails ? 0.11 : 0.012)), front = w.tails ? mix(hip, waist, 0.4) : bottom;
  const yHem = form.level(front).y, yB = mix(form.level(waist).y, form.level(tip).y, w.closes), a = form.level(under).a;
  const drape = (s: number, th: number): number => {
    const yb = yB - 0.01, k = form.level(s), x = k.a * sin(th), y = k.y - yb, r = hypot(x, y), skirt = ramp(waist - 0.01, bottom, s);
    const pull = th < Q && w.lapels !== 'peak' ? 0.0028 * exp(-(((r - 0.045) / 0.035) ** 2)) * cos(5 * Math.atan2(abs(y), x + 1e-4) + 0.6) : 0;
    if (w.long) return pull * (w.double ? 0 : 1);
    return pull + skirt * (0.006 + 0.0025 * sin(th * 5 + 1.1)) + (th > Q ? 0.002 * sin(th * 7) * ramp(under, waist, s) : 0);
  };
  const cut: TorsoCut = {
    e, shape: drape,
    hem: (th) => (w.tails ? mix(front, bottom, ramp(1.12, 1.5, th)) : bottom + 0.006 * cos(th)),
    edge: w.long ? opening(t, yB, lap, yHem, 0, 1e-4) : opening(t, yB, lap, yHem, w.tails ? 0.02 : 0.05, w.tails ? 0.012 : 0.05), lapped: w.double ? lap : undefined,
    scye: { front: 0.52, back: 0.44, tip, under: under - 0.004 }, armhole: 'seam', neckline: 'seam', middle: 'seam',
  };
  const { knee, hip: joint } = t.fig.leg, coat = w.long?.fitted ? { ...w.long, hem: w.long.hem * knee, at: w.long.at * joint } : w.long;
  const hole = t.torso(cloth, cloth, cut), skirts = coat ? coatSkirt(t, coat, cloth, seam, e, lap) : null;

  const L = t.armLength, end = L * w.sleeves - 0.008, r1 = max(t.bare(end) + 0.0165, t.cuff(end) + 0.0065), L1 = t.fig.arm.shoulder.distanceTo(t.fig.arm.elbow);
  const wide = (d: number, g: number): number => mix(t.bare(d) + 0.0165, r1, ramp(L1, end, d)) + 0.004 * exp(-(((d - 0.08) / 0.07) ** 2)) + t.crumple(d, g, end, 0.85);
  t.sleeve(cloth, hole, e, end, wide, 'free');
  if (cuffs) t.band(cuffs, end - 0.052, end + 0.001, (d) => r1 + 0.0055 + 0.003 * ramp(end, end - 0.05, d), e + 0.003);
  else for (let i = 0; i < 3; i++) buttons.push(...both(t.round(end - 0.016 - i * 0.0145, PI * 1.38, r1 + 0.0022, 0), 0.0072, w.buttons.color));

  if (w.elbows) {
    const patch = bolt(w.elbows), half = 0.034;
    t.pair(patch, line(10).map((v) => line(10).map((u) => {
      const k = 2 * v - 1, d = L1 + k * half, g = PI * 1.5 + ((2 * u - 1) * half * 0.86 * (1 - 0.92 * k ** 4) ** 0.5) / wide(d, PI * 1.5);
      return t.round(d, g, wide(d, g) + 0.0022, e + 0.0022);
    })), { borders: ['free', 'free', 'free', 'free'], thick: 0.002 });
  }

  if (w.lapels === 'shawl') shawl(t, facing, cut, yB, e, a * 0.37, 0.016, true, w.flower ? bolt(w.flower) : null);
  else notched(t, w.lapels === 'peak', facing, cloth, cut.edge!, yB, e, a, w.flower ? bolt(w.flower) : null, w.double ?? false);
  if (w.belt) belted(t, bolt({ weave: 'pearl', color: w.belt.hide }), bolt(w.belt.metal), e);
  if (w.trench) trench(t, cloth, bolt(w.trench.buckle), cut, e, end, r1, buttons, w.buttons.color);

  if (w.tails || (w.long && !w.trench)) for (const side of [1, -1]) { const q = t.behind(side * a * 0.26, form.level(waist).y - 0.004, e + 0.004); buttons.push({ at: q.p, out: q.n, w: q.w, size: 0.0105, color: w.buttons.color }); }
  if (w.tails) for (let i = 0; i < 3; i++) for (const side of [1, -1]) buttons.push(t.button(side * (0.045 + i * 0.006), yB - 0.012 - i * 0.026 + 0.03, e + 0.003, 0.0105, w.buttons.color));
  else if (w.frogs) frogs(t, bolt(w.frogs), yB - 0.012, mix(yHem, yB, 0.34), w.buttons.count, a, e + 0.0052);
  else if (w.double) for (let i = 0; i < w.buttons.count; i++) for (const side of [1, -1]) {
    const last = i === w.buttons.count - 1 && w.trench, x = side * (lap - 0.014) * (1 - 0.12 * (i / max(1, w.buttons.count - 1)));
    const low = form.level(waist).y + (w.belt ? 0.04 : 0.022), y = last ? form.level(waist).y - 0.075 : mix(yB - 0.016, low, i / max(1, w.buttons.count - (w.trench ? 2 : 1)));
    if (last && skirts) { const q = skirts(x, y, 0.0042); buttons.push({ at: q.p, out: q.n, w: q.w, size: 0.0115, color: w.buttons.color }); } else buttons.push(t.button(x, y, e + 0.0046, 0.0115, w.buttons.color));
  }
  else for (let i = 0; i < w.buttons.count; i++) buttons.push(t.button(0.001, mix(yB - 0.01, mix(yHem, yB, 0.45), i / max(1, w.buttons.count - 1)), e + 0.0042, 0.0125, w.buttons.color));

  if (w.belt && skirts) for (const side of [1, -1]) { const q = skirts(side * (lap - 0.014) * 0.86, form.level(waist).y - 0.042, 0.0042); buttons.push({ at: q.p, out: q.n, w: q.w, size: 0.0115, color: w.buttons.color }); }
  if (w.piping && coat && skirts) {
    const c = bolt(w.piping), y0 = form.level(waist).y - 0.02, s = line(40).map((k) => skirts(lap * (1 - 0.35 * k), mix(y0, coat.hem + 0.004, k), 0.0032));
    rope(c, s, () => 0.0013, 4);
    rope(c, line(30).map((k) => { const y = mix(y0 + 0.02, yB - 0.004, k); return t.front(-cut.edge!(y), y, e + 0.0042); }), () => 0.0013, 4);
  }
  if (w.piping && !coat) for (const side of [1, -1]) {
    const q = line(36).map((k) => { const y = mix(yHem + 0.012, yB - 0.004, k); return t.front(side * Math.abs(cut.edge!(y)), y, e + 0.0042); });
    if (side < 0) rope(bolt(w.piping), q, () => 0.0016, 5);
  }
  if (skirts) t.pair(cloth, line(8).map((v) => line(4).map((u) => { const x = a * 0.6 + v * 0.022 + (u - 0.5) * 0.02, y = form.level(waist).y - 0.075 - v * 0.085; return { ...skirts(x, y, 0.0034), uv: [x, y] as [number, number], on: undefined }; })), { borders: ['free', 'free', 'free', 'free'], thick: 0.0026 });
  const px = form.level(hip).a * 0.52, py = form.level(mix(bottom, waist, 0.62)).y, long = a * 0.54;
  if (w.pockets === 'flap') {
    t.patch(cloth, (u, v) => [px + (u - 0.5) * long, py - v * 0.036 * (1 - 0.12 * abs(2 * u - 1) ** 6) + (u - 0.5) * long * -0.06], (_, v) => e + 0.0062 + drapeAt(px, py) + 0.002 * v, [long, 0.036]);
    t.patch(cloth, (u, v) => [px + (u - 0.5) * (long + 0.006), py + 0.005 - v * 0.006 + (u - 0.5) * long * -0.06], () => e + 0.0052 + drapeAt(px, py), [long, 0.006]);
  } else if (w.pockets === 'patch') {
    const deep = a * 0.46, R = 0.3;
    t.patch(cloth, (u, v) => { const q = max(0, (v - 1 + R) / R), inn = 1 - 0.16 * (1 - sqrt(max(0, 1 - q * q))); return [px + (u - 0.5) * long * inn, py + 0.012 - v * deep]; }, () => e + 0.0065 + drapeAt(px, py), [long, deep]);
    if (cuffs) t.patch(cuffs, (u, v) => [px + (u - 0.5) * (long + 0.004), py + 0.014 - v * 0.02], () => e + 0.009 + drapeAt(px, py), [long, 0.02]);
  }
  function drapeAt(x: number, y: number): number { const s = form.at(y); return drape(s, form.round(s, x)); }
  if (w.trench) return { cut, ends: end };
  const bx = a * 0.56, by = form.level(mix(under, tip, 0.12)).y, bw = a * 0.32;
  t.patch(w.lapels === 'shawl' && cuffs ? cuffs : cloth, (u, v) => [bx + (u - 0.5) * bw, by + (v - 0.5) * 0.014 + (u - 0.5) * bw * 0.2], () => e + 0.0032, [bw, 0.014], {}, false);
  if (silk) for (const [dx, h, lean] of [[-0.009, 0.036, -0.22], [0.009, 0.028, 0.28]]) {
    t.patch(silk, (u, v) => [bx + dx + (u - 0.5) * bw * 0.7 * (1 - v * 0.9) + v * h * lean, by + v * h + (u - 0.5) * bw * 0.2 * (1 - v)], (u, v) => e + 0.0022 + 0.0045 * sin(PI * v ** 0.7) * sin(PI * (0.15 + 0.7 * u)), [0.075, 0.07], { borders: ['none', 'none', 'free', 'free'] }, false);
  }
  return { cut, ends: end };
}

function coatSkirt(t: Cutter, w: { hem: number; at: number; wide: number }, cloth: Cloth, seam: number, e: number, lap: number): (x: number, y: number, up: number) => Pt {
  const { form, hip } = t.fig, yTop = form.level(seam).y + 0.004, yHip = form.level(hip).y - 0.01, COLS = t.steps(0.62, 26, t.cell * 1.3);
  const out = (y: number, th: number): number => {
    const down = ramp(yHip + 0.06, w.hem, y), behind = ramp(0.2, -0.8, cos(th));
    return 0.030 * down + 0.016 * down * behind + 0.007 * down ** 1.2 * sin(abs(th) * 6.5 + 0.9) * ramp(0.35, 0.9, abs(th));
  };
  const gap = (y: number): number => { const above = ramp(w.at + w.wide * 1.5, w.at + w.wide * 0.35, y), below = ramp(w.at - w.wide * 0.9, w.at - w.wide * 2.6, y); return max(0.002, above * mix(w.wide, 0.024, below)); };
  const spot = (y: number, th: number, up: number): Pt => hung(t, y, th, e + up, out(y, th));
  const across = (y: number, x: number): number => {
    let lo = 0, hi = Q;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (spot(y, m, 0).p[0] < abs(x)) lo = m; else hi = m; }
    return Math.sign(x) * lo;
  };
  const rows = line(t.steps(yTop - w.hem, 13, t.cell * 1.4));
  for (const over of [0.0022, -0.0014]) {
    const grid = rows.map((k) => {
      const y = mix(yTop, w.hem, k), from = across(y, -lap * (1 - 0.35 * k)), to = PI - across(y, gap(y));
      let along = 0, was: V3 | null = null;
      return line(COLS).map((u) => {
        const th = mix(from, to, u), q = spot(y, th, over * exp(-((max(0, abs(th) * 0.16 - lap) / 0.03) ** 2)));
        if (was) along += hypot(q.p[0] - was[0], q.p[2] - was[2]);
        was = q.p;
        return { ...q, uv: [along, y] as [number, number] };
      });
    });
    cloth.sheet(over > 0 ? grid : mirrored(grid), { borders: ['seam', 'free', 'free', 'free'], thick: 0.0028 });
  }
  return (x, y, up) => spot(y, across(y, x), up);
}

function trench(t: Cutter, cloth: Cloth, metal: Cloth, cut: TorsoCut, e: number, end: number, cuffR: number, buttons: Button[], color: number): void {
  const { form, waist, under, tip, neck } = t.fig, { scye } = cut, CLEAR = 0.014;
  const reach = (s: number, back: boolean): number => {
    const f = Math.acos(1 - 2 * min(1, max(0, (s - scye.under) / (scye.tip - scye.under))));
    return (back ? scye.back : scye.front) * sin(f) ** 0.8 + (s > scye.under - 0.01 && s < scye.tip + CLEAR ? CLEAR / form.level(min(s, scye.tip)).a : 0);
  };
  const low = under - 0.012, high = neck - 0.02;
  cloth.sheet(mirrored(line(t.steps(high - low, 7, t.cell * 1.3)).map((v) => { const s = mix(high, low + 0.02, v), y = form.level(s).y, to = Q - reach(s, false), from = min(to - 0.05, form.round(s, max(0.004, cut.edge!(y)) + 0.012)); return line(9).map((u) => {
    const s1 = s - 0.02 * v * sin(PI * min(1, u * 0.9 + 0.1)), th = mix(from, to, u);
    return t.lay(s1, th, e + 0.0036, [u * 0.11, y]);
  }); })), { borders: ['none', 'free', 'none', 'free'], thick: 0.003 });
  t.pair(cloth, line(t.steps(neck - low, 8, t.cell * 1.3)).map((v) => { const s = mix(neck - 0.012, low, v), to = Q + reach(s, true); return line(10).map((u) => {
    const th = mix(PI, to, u);
    return t.lay(s - 0.018 * v * cos(u * Q), th, e + 0.0034 + 0.0065 * v * v, [-u * 0.15, form.level(s).y]);
  }); }), { borders: ['none', 'free', 'none', 'free'], thick: 0.003 });
  const s0 = tip + 0.004, s1 = mix(tip, neck, 0.8), half = 0.0155;
  t.pair(cloth, line(8).map((v) => line(4).map((u) => {
    const s = mix(s0, s1, v), wide = half * (v > 0.86 ? 1 - 0.55 * ((v - 0.86) / 0.14) : 1), z = (2 * u - 1) * wide, k = form.level(s);
    return t.lay(s, Q - Math.asin(max(-0.9, min(0.9, z / (z > 0 ? k.f : k.b)))), e + 0.0075, [z, s]);
  })), { borders: ['seam', 'free', 'free', 'free'], thick: 0.0028 });
  const q = t.lay(mix(s0, s1, 0.86), Q, e + 0.0105, [0, 0]);
  buttons.push(...both(q, 0.0085, color));
  t.band(cloth, end - 0.052, end - 0.03, () => cuffR + 0.0042, e + 0.0042);
  const belt = 0.021, on = e + 0.0085, mid = waist - 0.004;
  t.pair(cloth, line(t.steps(0.5, 24)).map((u) => line(4).map((v) => { const s = mix(mid - belt, mid + belt, v); return t.lay(s, u * PI, on + 0.0012 * sin(PI * v) + 0.0008 * sin(u * 31), [s, u * 0.45]); })), { borders: ['none', 'none', 'free', 'free'], thick: 0.0032 });
  const y0 = form.level(mid).y, tongue = line(9).map((k) => line(5).map((v) => { const x = 0.022 + k * 0.082, y = y0 + (v - 0.5) * belt * 1.8 * (k > 0.88 ? 1 - 0.6 * ((k - 0.88) / 0.12) : 1) - 0.016 * k * k; return t.front(x, y, on + 0.0052 + 0.002 * sin(PI * k), [y, x]); }));
  cloth.sheet(tongue, { borders: ['none', 'free', 'free', 'free'], thick: 0.0028 });
  const at = t.front(0.004, y0, on + 0.007), n = new Vector3(...at.n), up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new Vector3().crossVectors(up, n);
  metal.sheet(line(28).map((k) => { const g = 2 * PI * k, c = cos(g), s = sin(g), f = (abs(c) ** 5 + abs(s) ** 5) ** -0.2; return Array.from({ length: 6 }, (_, j) => {
    const r = (2 * PI * j) / 6, d = new Vector3().addScaledVector(up, c).addScaledVector(side, s), o = d.clone().multiplyScalar(cos(r)).addScaledVector(n, sin(r));
    const p = new Vector3(...at.p).addScaledVector(up, c * f * 0.0245).addScaledVector(side, s * f * 0.019).addScaledVector(o, 0.0028);
    return { p: p.toArray() as V3, n: o.toArray() as V3, uv: [0, 0] as [number, number], w: at.w };
  }); }), { tube: true, faced: true });
}

type Spot = { p: V3; n: V3; w: Pt['w'] };
function rope(c: Cloth, pts: Spot[], r: (k: number) => number, around = 7): void {
  c.sheet(pts.map((q, i) => {
    const b = pts[max(0, i - 1)].p, d = pts[min(pts.length - 1, i + 1)].p, n = new Vector3(...q.n), way = new Vector3(d[0] - b[0], d[1] - b[1], d[2] - b[2]).normalize(), side = new Vector3().crossVectors(way, n).normalize(), up = new Vector3().crossVectors(side, way), R = r(i / (pts.length - 1));
    return Array.from({ length: around }, (_, j) => { const g = (2 * PI * j) / around, o = side.clone().multiplyScalar(cos(g)).addScaledVector(up, sin(g)); return { p: [q.p[0] + o.x * R, q.p[1] + o.y * R, q.p[2] + o.z * R] as V3, n: o.toArray() as V3, uv: [g * R, i * 0.004] as [number, number], w: q.w }; });
  }), { tube: true, faced: true });
}

function star(c: Cloth, q: Spot, R: number, tips: number, rise = 0.003): void {
  const n = new Vector3(...q.n).normalize(), up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new Vector3().crossVectors(up, n), J = tips * 4;
  c.sheet(line(4).map((k) => Array.from({ length: J }, (_, j) => { const g = (2 * PI * j) / J, m = j % 4, r = R * k * (m === 0 ? 1 : m === 2 ? 0.42 : 0.64), h = rise + R * 0.28 * (1 - k); const v = up.clone().multiplyScalar(cos(g) * r).addScaledVector(side, sin(g) * r).addScaledVector(n, h); return { p: [q.p[0] + v.x, q.p[1] + v.y, q.p[2] + v.z] as V3, n: q.n, uv: [0, 0] as [number, number], w: q.w }; })), { tube: true, borders: ['none', 'free', 'none', 'none'], thick: 0.0016 });
}

function belted(t: Cutter, hide: Cloth, metal: Cloth, e: number): void {
  const { form, waist } = t.fig, mid = waist - 0.004, y = form.level(mid).y, on = e + 0.0075, half = 0.0165;
  t.pair(hide, line(t.steps(0.5, 30)).map((u) => line(6).map((v) => { const o = (2 * v - 1) * half, s = form.at(y + o); return t.lay(s, u * PI, on + 0.0016 * (1 - (2 * v - 1) ** 4), [o, u * 0.45]); })), { borders: ['none', 'none', 'free', 'free'], thick: 0.0036 });
  const plate = (cx: number, w: number, h: number, up: number): void => metal.sheet(line(5).map((k) => Array.from({ length: 32 }, (_, j) => {
    const g = (2 * PI * j) / 32, c = cos(g), s = sin(g), f = (abs(c) ** 7 + abs(s) ** 7) ** (-1 / 7), r = min(1, k * 1.25), q = t.front(cx + s * f * w * r, y + c * f * h * r, on + (k > 0.85 ? 0.001 : up));
    return { ...q, on: undefined };
  })), { tube: true, borders: ['none', 'free', 'none', 'none'], thick: 0.001 });
  plate(0, 0.0215, 0.021, 0.0075); plate(0.034, 0.0095, 0.0185, 0.0062); plate(-0.034, 0.0095, 0.0185, 0.0062);
  const q = t.front(0, y, on + 0.0082), up = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0);
  t.ring(metal, q.p, up, side, q.w, 0.0128, 0.0128, 0.0018, 28);
  star(metal, q, 0.0095, 5, 0.001);
  for (const x of [-0.034, 0.034]) for (const h of [-0.008, 0.008]) { const b = t.front(x, y + h, on + 0.0075); t.ring(metal, b.p, up, side, b.w, 0.0022, 0.0022, 0.0014, 10); }
}

export function chained(t: Cutter, c: Cloth, e: number, over: number, bow: boolean): void {
  const { form, neck, neckR } = t.fig, y = form.level(neck).y - (bow ? 0.044 : 0.022), x = neckR * (bow ? 1.05 : 0.6), pin = (s: number): Pt => t.front(s * x, y, e + over);
  for (const drop of [0.05, 0.066]) t.thread(c, line(44).map((k) => { const v = 2 * k - 1; return t.front(v * x, y - drop * (1 - v * v), e + 0.004 + over * v ** 4); }), 0.0078, 0.0039, true, 7);
  for (const s of [1, -1]) star(c, pin(s), 0.0125, 5, 0.004);
}

export const capeStand = (arm: number): number => arm + 0.045;
export function cape(t: Cutter, w: NonNullable<Wear['cape']>, bolt: Bolt, e: number): void {
  const { form, neck, neckR, under, leg, arm, rig } = t.fig, yN = form.level(neck).y + 0.006, S = arm.shoulder, yS = S.y - 0.005, hem = capeHem(leg.ankle, leg.knee - leg.ankle);
  const r0 = neckR + 0.022, tail = rig.has('tail0') ? rig.rest('tail0').y + 0.05 : 0, breast = form.level(under);
  const wide = S.x + arm.r[0] + e + 0.022, back = breast.b + e + 0.02, front = breast.f + e + 0.016;
  const N = t.steps(yN - hem, 28, t.cell * 2), M = t.steps(0.7, 36, t.cell * 1.7), TOP = 0.26, tube = arm.r[0] + 0.03;
  const radius = line(N).map((k) => {
    const down = max(0, (k - TOP) / (1 - TOP)), broad = mix(S.x - arm.r[0] * 0.15, wide, ramp(0, 0.4, down)), from = mix(1.2, Q, ramp(0.02, TOP * 0.8, k)) + (Math.atan2(capeStand(arm.r[0]), broad) + 0.05) * ramp(TOP * 0.7, TOP * 1.15, k);
    return line(M).map((u) => {
      const a = mix(from, PI, u), s = sin(a), c = cos(a), z = c > 0 ? front : back, r1 = (abs(s / broad) ** 2.5 + abs(c / z) ** 2.5) ** (-1 / 2.5);
      const q = min(1, k / TOP) * Q, y = k < TOP ? yS + (yN - yS) * cos(q) ** 0.75 : mix(yS, hem, down);
      let r = mix(r0, r1, sin(q)) + down * (0.075 + 0.05 * abs(s) + 0.05 * max(0, -c));
      for (let i = 0; i < 40 && y < yN - 0.02 && form.depth([s * r, y, c * r]) < e + 0.012; i++) r += 0.004;
      return { r, y, a, down };
    });
  });
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < N; i++) for (let j = 0; j <= M; j++) { const l = radius[i], v = (l[max(0, j - 1)].r + l[min(M, j + 1)].r + radius[i - 1][j].r + radius[i + 1][j].r) / 4; l[j].r = max(l[j].r, v); }
  const over = (p: V3, lift: number): V3 => {
    const x = abs(p[0]), y = p[1] - S.y, z = p[2] - S.z, d = hypot(y, z), short = (tube + lift - d) * ramp(S.x - arm.r[0], S.x - arm.r[0] * 0.3, x);
    if (short <= 0) return p;
    const g = Math.atan2(max(y, 0.2 * tube), min(z, 0));
    return [p[0], p[1] + sin(g) * short, p[2] + cos(g) * short];
  };
  const pull = (p: V3, a: number): Pt['w'] => {
    const x = abs(p[0]), sd = p[0] >= 0 ? 'L' : 'R', out = 0.5 * ramp(S.x * 0.72, wide, x) * ramp(S.y, S.y + arm.r[0], p[1]);
    return [[`arm${sd}`, out], ...capePull(a, p[1], sd, S.y, hem, arm.r[0]).map(([bone, w]): [string, number] => [bone, w * (1 - out)])];
  };
  const sheetOf = (lift: number): Pt[][] => radius.map((row, i) => {
    let along = 0, was: V3 | null = null;
    return row.map(({ r, y, a, down }, j) => {
      const fold = 0.017 * down ** 0.9 * (sin(a * 10.5 + 0.7) + 0.35 * sin(a * 17 + 2 + y * 3)), slit = tail > hem && y < tail ? 0.05 * ramp(tail, tail - 0.1, y) : 0;
      const a1 = a > PI - 0.5 ? min(a, a - (slit / r) * ramp(PI - 0.5, PI, a)) : a, R = r + fold + 0.012 * down * exp(-((j / 3) ** 2)), at = (l: number): V3 => over([sin(a1) * (R + l), y, cos(a1) * (R + l)], l), p = at(lift);
      if (was) along += hypot(p[0] - was[0], p[2] - was[2]);
      was = p;
      const top = 1 - min(1, (i / N) / TOP);
      return { p, n: [sin(a1), top * 1.6 + 0.05, cos(a1)] as V3, uv: [along, y] as [number, number], w: pull(at(0), a) };
    });
  });
  t.pair(bolt(w.cloth), sheetOf(0), { borders: ['none', 'free', 'free', tail > hem ? 'free' : 'none'], thick: 0.0026 });
  const inside = sheetOf(-0.007).slice(Math.ceil(N * TOP) + 1).map((row) => [...row].reverse().map((q) => ({ ...q, n: q.n.map((v) => -v) as V3 })));
  t.pair(bolt(w.lining), inside, { borders: ['none', 'none', 'none', 'none'], thick: 0.0004 });
  const leaf = line(t.steps(0.3, 20, t.cell * 1.4)).map((v) => line(7).map((u) => {
    const a = mix(0.26, PI, v), point = exp(-((v / 0.16) ** 2)), h = 0.026, turn = 0.3, k = u < turn ? u / turn : (u - turn) / (1 - turn), long = 0.04 + 0.02 * point;
    const r = u < turn ? mix(r0 - 0.004, r0 + 0.001, k) : r0 + 0.003 + 0.010 * sqrt(1 - (1 - k) ** 2) + (0.028 + 0.012 * abs(sin(a))) * k ** 1.3, y = u < turn ? mix(yN - 0.006, yN + h, k) : yN + h + 0.002 + 0.006 * k - long * k ** 1.25 * (1 - 0.5 * abs(sin(a)));
    return { p: [sin(a) * r, y, cos(a) * r] as V3, n: [sin(a), 0.7, cos(a)] as V3, uv: [u * 0.06, v * 0.3] as [number, number], w: [['chest', 1]] as Pt['w'] };
  }));
  t.pair(bolt(w.cloth), leaf, { borders: ['free', 'none', 'none', 'free'], thick: 0.003 });
  const cord = bolt(w.metal);
  for (const m of [1, -1]) rope(cord, [...leaf[0], ...leaf.slice(1).map((r) => r[7])].map((q) => ({ p: [q.p[0] * m, q.p[1] + 0.001, q.p[2]] as V3, n: [q.n[0] * m, q.n[1], q.n[2]] as V3, w: q.w })), () => 0.0013, 4);
}

function frogs(t: Cutter, cord: Cloth, yTop: number, yLow: number, count: number, a: number, e: number): void {
  const tube = (path: [number, number][], r: number): void => {
    const pts = path.map(([x, y]) => t.front(x, y, e));
    cord.sheet(pts.map((q, i) => {
      const b = pts[max(0, i - 1)].p, c = pts[min(pts.length - 1, i + 1)].p, n = new Vector3(...q.n), way = new Vector3(c[0] - b[0], c[1] - b[1], c[2] - b[2]).normalize(), side = new Vector3().crossVectors(way, n).normalize();
      return Array.from({ length: 6 }, (_, j) => { const g = (2 * PI * j) / 6, o = side.clone().multiplyScalar(cos(g)).addScaledVector(n, sin(g)); return { p: [q.p[0] + o.x * r, q.p[1] + o.y * r, q.p[2] + o.z * r] as V3, n: o.toArray() as V3, uv: [g * r, i * 0.004] as [number, number], w: q.w }; });
    }), { tube: true, faced: true });
  };
  for (let i = 0; i < count; i++) {
    const y = mix(yTop, yLow, i / max(1, count - 1)), long = a * 0.36, R = 0.0105;
    for (const side of [1, -1]) {
      const path: [number, number][] = [[side * 0.004, y + 0.0032], [side * (long - R * 1.6), y + 0.0032]];
      const cx = long, loops = 42;
      for (let k = 1; k < loops; k++) { const g = PI + (2 * PI * k) / loops, r = R * (1 + 0.62 * cos(3 * g)); path.push([side * (cx + r * cos(g) * 1.25), y - r * sin(g) * 1.25]); }
      path.push([side * (long - R * 1.6), y - 0.0032], [side * 0.004, y - 0.0032]);
      const fine: [number, number][] = [];
      path.forEach((p, k) => { const n = path[k + 1]; if (!n) { fine.push(p); return; } const m = max(1, Math.round(hypot(n[0] - p[0], n[1] - p[1]) / 0.006)); for (let j = 0; j < m; j++) fine.push([mix(p[0], n[0], j / m), mix(p[1], n[1], j / m)]); });
      tube(fine, 0.0024);
    }
    const q = t.front(0, y, e + 0.004), n = new Vector3(...q.n);
    cord.sheet(line(7).map((v) => Array.from({ length: 10 }, (_, j) => { const g = (2 * PI * j) / 10, d = new Vector3(sin(PI * v) * cos(g), -cos(PI * v), sin(PI * v) * sin(g)); return { p: [q.p[0] + d.x * 0.0085, q.p[1] + d.y * 0.0075, q.p[2] + d.z * 0.0065] as V3, n: [d.x + n.x * 0.01, d.y, d.z] as V3, uv: [0, 0] as [number, number], w: q.w }; })), { tube: true, faced: true });
  }
}

function notched(t: Cutter, peak: boolean, facing: Cloth, cloth: Cloth, edge: (y: number) => number, yB: number, e: number, chest: number, bloom: Cloth | null, double = false): void {
  const { form, neck, tip } = t.fig, yN = form.level(neck).y, yG = min(form.level(tip).y + 0.004, mix(yB, yN, 0.8)), width = chest * (double ? 0.47 : 0.4);
  const dx = edge(yN) - edge(yB + 1e-4), dy = yN - yB, l = hypot(dx, dy), along: [number, number] = [dx / l, dy / l], out: [number, number] = [dy / l, -dx / l];
  const G: [number, number] = [edge(yG), yG];
  const rise = 0.16, dir = ((): [number, number] => { const v: [number, number] = [out[0] + along[0] * rise, out[1] + along[1] * rise], k = hypot(...v); return [v[0] / k, v[1] / k]; })();
  const gorge = (u: number): [number, number] => {
    const p: [number, number] = [G[0] + dir[0] * width * u, G[1] + dir[1] * width * u];
    if (peak && u > 0.6) { const k = ((u - 0.6) / 0.4) * 0.036; p[0] += along[0] * k * 0.8 + 0.006 * (u - 0.6); p[1] += along[1] * k * 1.1; }
    return p;
  };
  const tipAt = gorge(1), R = t.steps(yG - yB, 14, t.cell * 0.8) + 5, C = peak ? 15 : 10, top = hypot(tipAt[0] - G[0], tipAt[1] - G[1]);
  const stands = (u: number, w: number, q = 1): number => 0.0035 * u + roll(u, w, 0.0062 * ramp(0, 0.2, q));
  const rollX = (y: number): number => edge(y);
  let yOut = yB;
  if (double) while (yOut < yG && edge(yOut) < 0) yOut += 0.002;
  const lapelFrom = (yB: number): Pt[][] => line(R).map((r) => 1 - (1 - r) ** 1.4).map((q) => line(C).map((u) => {
    const y = mix(yB - 0.004, yG, q), x = rollX(y);
    const ox = mix(edge(yB), tipAt[0], q) + out[0] * 0.012 * sin(PI * q ** 0.9), oy = mix(yB - 0.004, tipAt[1], q) + out[1] * 0.012 * sin(PI * q);
    let px = mix(x, ox, u), py = mix(y, oy, u);
    const near = peak ? 0.74 : 0.86;
    if (q > near) { const g = gorge(u), k = ramp(near, 1, q); px = mix(px, g[0], k); py = mix(py, g[1], k); }
    const w = max(0.004, hypot(ox - x, oy - y));
    return t.front(min(px, form.level(form.at(py)).a * 0.985), py, e + 0.0012 + stands(u, w, q), [u * width, q * 0.25]);
  }));
  const turned: SheetOptions = { borders: ['none', (j) => (j / C > 0.61 ? 'free' : 'seam'), 'none', 'free'], thick: 0.0032 };
  if (double) { facing.sheet(lapelFrom(yB).map((row) => row.map((q) => ({ ...q, p: q.p.map((v, k) => v + q.n[k] * 0.0012) as V3 }))), turned); facing.sheet(mirrored(lapelFrom(yOut)), turned); } else t.pair(facing, lapelFrom(yB), turned);

  const hole = gorge(0.6), hx = hole[0] - along[0] * 0.03, hy = hole[1] - along[1] * 0.03;
  if (bloom) flower(t, bloom, hx, hy, e + 0.006);
  else t.patch(facing, (u, v) => [hx + dir[0] * (u - 0.5) * 0.015 + along[0] * (v - 0.5) * 0.0024, hy + dir[1] * (u - 0.5) * 0.015 + along[1] * (v - 0.5) * 0.0024], () => e + 0.0052, [0.015, 0.0024], { thick: 0.0014 }, false);

  const stand = 0.016, fall = 0.036, S = gorge(0.62), K: [number, number] = [S[0] + along[0] * 0.024 + dir[0] * 0.008, S[1] + along[1] * 0.024 + dir[1] * 0.008], turn = 0.34;
  const inner: Path = (q) => {
    if (q <= turn) { const k = q / turn, y = mix(yG, yN, k), s = form.at(y); return { s: s + stand * ramp(0.35, 1, k), th: form.round(s, edge(y)), e: e + 0.0015 }; }
    return { s: neck + stand, th: mix(Q, PI, (q - turn) / (1 - turn)), e: e - 0.004 };
  };
  const ks = form.at(K[1]), kth = form.round(ks, K[0]);
  const outer: Path = (q) => {
    const k = ramp(0, 1, q / turn);
    if (q <= turn) return { s: mix(ks, neck - fall * 0.62, k), th: mix(kth, Q, k), e: e + 0.005 };
    return { s: neck - fall * 0.62, th: mix(Q, PI, (q - turn) / (1 - turn)), e: e + 0.0045 };
  };
  const rows = t.steps(0.32, 18, t.cell * 0.8), cols = 10;
  const grid = strip(t, rows, cols, inner, outer, (_, u) => roll(u, fall + stand, 0.0055), 0.05, 0.3);
  grid.forEach((row, i) => {
    const k = 1 - ramp(0, 0.2, i / rows);
    if (k > 0) row.forEach((_, j) => {
      const u = j / cols, tuck = 0.005 * max(0, 1 - i / rows / 0.2) * (1 - ramp(0.55, 0.7, u)), g = u < 0.7 ? gorge((u / 0.7) * 0.62).map((v, a) => v - along[a] * tuck) : [mix(S[0], K[0], (u - 0.7) / 0.3), mix(S[1], K[1], (u - 0.7) / 0.3)];
      const s = form.at(g[1]), th = form.round(s, g[0]), was = row[j].on!;
      row[j] = t.lay(mix(was[0], s, k), mix(was[1], th, k), e + mix(0.0018 + 0.0035 * u + roll(u, 0.045, 0.0055), 0.0002 + stands((u / 0.7) * 0.62, top), k * (1 - ramp(0.68, 0.9, u))), row[j].uv);
    });
  });
  t.pair(cloth, grid, { borders: [(j) => (j / cols > 0.6 ? 'free' : 'seam'), 'none', 'none', 'free'], thick: 0.0032 });
}

export function flower(t: Cutter, c: Cloth, x: number, y: number, e: number): void {
  const q = t.front(x, y, e), n = new Vector3(...q.n), a = new Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(), b = new Vector3().crossVectors(n, a);
  for (let layer = 0; layer < 4; layer++) {
    const R = 0.0175 - 0.0036 * layer, lift = 0.0022 * layer;
    c.sheet(line(4).map((k) => Array.from({ length: 36 }, (_, j) => {
      const g = (2 * PI * j) / 36, r = R * k * (1 + 0.09 * k * cos(g * 9 + layer * 1.7)), h = lift + 0.006 * k ** 1.6 + 0.0022 * k * k * sin(g * 9 + layer * 2.1);
      const v = n.clone().multiplyScalar(h).addScaledVector(a, r * cos(g)).addScaledVector(b, r * sin(g));
      return { p: [q.p[0] + v.x, q.p[1] + v.y, q.p[2] + v.z] as V3, n: q.n, uv: [r * cos(g), r * sin(g)] as [number, number], w: q.w };
    })), { tube: true, borders: ['none', 'free', 'none', 'none'], thick: 0.0008 });
  }
}

export function jersey(t: Cutter, w: NonNullable<Wear['jersey']>, cloth: Cloth, rib: Cloth): { cut: TorsoCut; ends: number | null } {
  const { form, waist, hip, under, tip, neck } = t.fig, e = w.sleeves ? 0.009 : LAYER.waistcoat, low = mix(hip, waist, 0.05), band = 0.032;
  const yV = form.level(mix(under, tip, 0.1)).y, k = form.level(neck);
  const slack = (s: number, th: number): number => 0.007 * exp(-(((s - low - band - 0.02) / 0.022) ** 2)) + 0.0016 * sin(th * 6 + s * 60) * ramp(under, waist, s) - 0.003 * ramp(low + band + 0.008, low + band - 0.004, s) - (w.sleeves ? 0 : 0.004 * ramp(under, tip, s));
  const edge = w.neck === 'v' ? (y: number): number => (y < yV ? 0 : mix(0, k.a * 0.985, min(1, (y - yV) / (k.y - yV)) ** 0.9)) : undefined;
  const cut: TorsoCut = {
    e, hem: () => low, edge, joined: edge ? yV : undefined, shape: slack, neckline: w.neck === 'v' ? 'free' : 'none', middle: 'none', armhole: w.sleeves ? 'seam' : 'free',
    scye: w.sleeves ? { front: 0.5, back: 0.42, tip, under } : { front: 0.62, back: 0.5, tip: tip + (neck - tip) * 0.26, under: under - 0.01 },
  };
  const hole = t.torso(cloth, cloth, cut);
  const ring = (a: number, b: number, out: (q: number) => number, free: ['free' | 'none', 'free' | 'none']): void => {
    const g = strip(t, t.steps(0.55, 26), t.steps(b - a, 3, t.cell * 0.7), (q) => ({ s: a, th: q * PI, e }), (q) => ({ s: b, th: q * PI, e }), (_, u) => out(u), 1, 1);
    let along = 0;
    g.forEach((row, i) => { if (i) along += hypot(row[1].p[0] - g[i - 1][1].p[0], row[1].p[2] - g[i - 1][1].p[2]); row.forEach((q) => { q.uv = [along, q.on![0]]; }); });
    t.pair(rib, g, { borders: ['none', 'none', ...free] });
  };
  ring(low - 0.002, low + band, (u) => 0.0022 + 0.002 * sin(PI * u), ['free', 'free']);
  if (w.neck === 'roll') {
    const h = 0.036, open = (u: number): number => 0.004 + 0.007 * sin(PI * min(1, max(0, u)));
    ring(neck - 0.012, neck + h, (u) => open(u) + 0.001 - e + 0.004, ['none', 'none']);
    ring(neck - 0.004, neck + h, (u) => open(u) + 0.0065 + 0.004 * (1 - u) ** 2 - e + 0.004, ['free', 'none']);
  } else {
    const wide = 0.018, yN = k.y;
    const g = strip(t, t.steps(0.45, 22), 3,
      (q) => { const f = min(1, q / 0.55), y = mix(yV, yN, f), s = form.at(y); return q <= 0.55 ? { s, th: form.round(s, edge!(y) - 0.003 * (1 - f)), e: e + 0.003 } : { s: neck, th: mix(Q, PI, (q - 0.55) / 0.45), e: e + 0.003 }; },
      (q) => { const f = min(1, q / 0.55), y = mix(yV - wide * 1.25, yN, f), s = form.at(y), x = edge!(y + wide * 1.25 * (1 - f)) + wide * f ** 0.4; return q <= 0.55 ? { s: mix(s, neck - wide, ramp(0.85, 1, f)), th: form.round(s, min(x, form.level(s).a * 0.99)), e: e + 0.0025 } : { s: neck - wide, th: mix(Q, PI, (q - 0.55) / 0.45), e: e + 0.0025 }; },
      (_, u) => 0.002 * sin(PI * u), wide, 0.4);
    g.forEach((row) => row.forEach((q) => { q.uv = [q.uv[1], q.uv[0]]; }));
    t.pair(rib, g, { borders: ['none', 'none', 'free', 'free'] });
  }
  if (!w.sleeves) return { cut, ends: null };
  const L = t.armLength, end = L - 0.002, cuff = 0.036, r = t.bare(end) + 0.008;
  t.sleeve(cloth, hole, e, end - cuff + 0.006, (d, g) => mix(t.bare(d) + 0.0165, r - 0.001, ramp(end - cuff - 0.012, end - cuff + 0.004, d)) + 0.006 * exp(-(((d - end + cuff + 0.022) / 0.018) ** 2)) + t.crumple(d, g, end - cuff, 1.1) * ramp(end - cuff, end - cuff - 0.02, d), 'none');
  t.band(rib, end - cuff, end, (d) => r + 0.0015 * sin((PI * (d - end + cuff)) / cuff), e);
  return { cut, ends: end };
}

export function trousers(t: Cutter, w: NonNullable<Wear['trousers']>, cloth: Cloth, braid: Cloth | null): { hem: number; cover: number } {
  const { form, crotch, waist, leg } = t.fig, e = LAYER.waist, full = w.full ?? 0, top = mix(crotch, waist, 0.9), yc = form.level(crotch).y;
  const F = 1.08, NO = 30, NI = 9, TOP = t.steps(top - crotch, 6), hem = w.hem ?? leg.ankle * (w.clear ? 0.86 : 0.55);
  const bare = (y: number): number => (y > leg.knee ? mix(leg.r[1], leg.r[0], (y - leg.knee) / (leg.hip - leg.knee)) : mix(leg.r[2], leg.r[1], max(0, (y - leg.ankle) / (leg.knee - leg.ankle))));
  const wideAt = (y: number): number => {
    const hemR = max(leg.r[2] + 0.02, w.hem ? 0 : leg.foot + 0.013) + full, thigh = leg.r[0] + 0.014 + full * 0.5, knee = max(leg.r[1] + 0.017, (thigh + hemR) / 2 - 0.004) + full * 0.35;
    const r = y > leg.knee ? mix(knee, thigh, ramp(leg.knee, yc, y)) : mix(hemR, knee, ramp(hem, leg.knee, y));
    return max(r, bare(y) + 0.009);
  };
  const ring = (y: number, b: number): V3 => {
    const r = wideAt(y), c = cos(b), s = sin(b), crisp = 0.0055 + 0.0025 * ramp(leg.knee, hem, y);
    let out = r * (1 + 0.035 * abs(c) - 0.03 * abs(s)) + crisp * (exp(-((sin(b / 2) / 0.09) ** 2)) + exp(-((sin((b - PI) / 2) / 0.09) ** 2)));
    const h = y - hem, front = max(0, c), back = max(0, -c);
    if (!w.hem) out += -0.0085 * exp(-(((h - 0.055) / 0.012) ** 2)) * front + 0.004 * exp(-(((h - 0.034) / 0.014) ** 2)) * front - 0.0045 * exp(-(((h - 0.075) / 0.016) ** 2)) * back;
    const k = y - leg.knee;
    out += 0.0035 * exp(-((k / 0.035) ** 2)) * back * cos(k * 150 + s * 1.5) + 0.0026 * exp(-(((y - yc + 0.045) / 0.035) ** 2)) * cos((y - yc) * 130 + c * 2) * max(0, -s);
    return [max(0.003, leg.x + out * s), 0, out * c * F];
  };
  const side = 1.08, bAt = (j: number): number => (j <= NO ? mix(-side, PI + side, j / NO) : mix(PI + side, 2 * PI - side, (j - NO) / (NI + 1)));
  const pull = (p: V3): Pt['w'] => {
    const [x, y] = p, th = ramp(leg.hip + 0.045, leg.hip - 0.06, y), own = mix(ramp(-0.05, 0.05, x), 1, ramp(yc + 0.02, yc - 0.05, y)), shin = ramp(leg.knee + 0.05, leg.knee - 0.05, y);
    if (y > yc) return t.body(p);
    return [['hips', 1 - th], ['thighL', th * own * (1 - shin)], ['shinL', th * own * shin], ['thighR', th * (1 - own)]];
  };
  const creaseF = Math.round((NO * side) / (PI + 2 * side)), creaseB = NO - creaseF, half = NO / 2;
  const measured = (row: Pt[]): Pt[] => {
    const d = [0];
    for (let j = 1; j < row.length; j++) d.push(d[j - 1] + hypot(row[j].p[0] - row[j - 1].p[0], row[j].p[2] - row[j - 1].p[2]));
    row.forEach((q, j) => { q.uv = [d[j] - (j <= half ? d[creaseF] : d[creaseB]), q.p[1]]; });
    return row;
  };
  const above = line(TOP).map((k) => measured(Array.from({ length: NO + 1 }, (_, j) => {
    const s = mix(top, crotch, k), th = (PI * j) / NO, q = t.lay(s, th, e, [0, 0]);
    const c = 0.004 * (1 - 0.6 * (1 - k)) * (exp(-(((j - creaseF) / 0.9) ** 2)) + exp(-(((j - creaseB) / 0.9) ** 2)));
    return { ...q, p: [q.p[0] + q.n[0] * c, q.p[1] + q.n[1] * c, q.p[2] + q.n[2] * c] as V3 };
  })));
  t.pair(cloth, above, { borders: ['free', 'none', 'seam', 'seam'], seams: [half] });

  const yP = form.level(mix(crotch, waist, 0.62)).y, yQ = form.level(mix(crotch, waist, 0.2)).y, aP = form.level(mix(crotch, waist, 0.4)).a;
  t.patch(cloth, (u, v) => [aP * mix(0.9, 0.74, v) + (u - 0.5) * 0.004, mix(yQ, yP, v)], () => e + 0.0016, [0.004, yP - yQ], { thick: 0.0016 });

  const fork = above[TOP], C = NO + 1 + NI, N = t.steps(yc - hem, 24, t.cell * 0.85);
  const slope = (b: number): number => (w.hem ? 0 : 0.5 * (1 + cos(b)) * max(0, leg.foot * 1.95 - hem) * 0.8);
  const point = (k: number, j: number, extra = 0): V3 => {
    const b = bAt(j), low = hem + slope(b), y = mix(yc, low, k), g = ring(y, b);
    g[0] += sin(b) * extra; g[2] += cos(b) * extra;
    let from: V3;
    if (j <= NO) from = fork[j].p;
    else { const q = (j - NO) / (NI + 1); from = [0, yc - 0.022 * sin(PI * q), mix(fork[NO].p[2], fork[0].p[2], q)]; }
    const m = ramp(yc, yc - 0.075, y);
    return [mix(from[0] + (j > NO ? 0.004 * k * 8 : 0), g[0], m), y + (from[1] - yc) * (1 - m), mix(from[2], g[2], m)];
  };
  const legGrid = (ks: number[], extra: (k: number) => number): Pt[][] => ks.map((k) => measured(Array.from({ length: C }, (_, j) => {
    const p = point(k, j, extra(k)), b = bAt(j);
    return { p, n: [sin(b), 0, cos(b)] as V3, uv: [0, 0] as [number, number], w: pull(p) };
  })));
  const mid = creaseF + (creaseB - creaseF) / 2;
  t.pair(cloth, legGrid(line(N), () => 0), { tube: true, borders: ['none', w.turnUps ? 'none' : 'free', 'none', 'none'], seams: [mid, NO + Math.round((NI + 1) / 2)] });
  if (w.turnUps) {
    const deep = 0.034 / (yc - hem);
    t.pair(cloth, legGrid(line(4).map((k) => mix(1 - deep, 1.004, k)), (k) => 0.0052 + 0.0012 * ramp(1 - deep * 0.4, 1 - deep, k)), { tube: true, borders: ['free', 'free', 'none', 'none'], thick: 0.0035 });
  }
  if (braid) {
    const rows = [...above.map((r) => r), ...legGrid(line(N), () => 0)];
    t.pair(braid, rows.map((r) => [-1, 0, 1].map((o) => { const q = r[mid + o], c = r[mid], f = 0.42; const p = c.p.map((v, i) => mix(v, q.p[i], f) + q.n[i] * 0.0022) as V3; return { ...q, p, on: undefined }; })), { borders: ['none', 'none', 'free', 'free'], thick: 0.002 });
  }
  return { hem: hem + (w.hem ? 0 : 0.03), cover: top };
}

function hung(t: Cutter, y: number, a: number, e: number, d: number): Pt {
  const { form, hip, leg } = t.fig, yHip = form.level(hip).y - 0.01, s = form.at(max(y, yHip));
  const q = form.point(s, a, e), h = hypot(q.n[0], q.n[2]) || 1, p: V3 = [q.p[0] + (q.n[0] / h) * d, y > yHip ? q.p[1] : y, q.p[2] + (q.n[2] / h) * d];
  const back = ramp(0.35, -0.35, cos(a)), shin = ramp(leg.knee + 0.05, leg.knee - 0.08, y), left = ramp(-0.05, 0.05, p[0]), hangs = back * ramp(yHip + 0.05, yHip - 0.045, y), w: Pt['w'] = [];
  const front = 1 - hangs, over = ramp(0.35, 0.75, cos(a)), mid = over * ramp(0.055, 0.005, abs(p[0])) * ramp(yHip, yHip - 0.06, y);
  for (const [side, k] of [['L', left], ['R', 1 - left]] as const) if (k > 0) {
    w.push([`skirt${side}`, k * hangs * (1 - shin)], [`hem${side}`, k * hangs * shin]);
    if (shin > 0) w.push([`thigh${side}`, k * front * (1 - shin) * (1 - over)], [`shin${side}`, k * front * shin * (1 - over)], [`lap${side}`, k * front * (1 - shin) * over], [`drape${side}`, k * front * shin * over]);
  }
  if (shin <= 0) for (const [bone, k] of t.body(p)) {
    const side = bone.startsWith('thigh') ? bone.slice(-1) : null;
    w.push([bone, k * front * (side ? 1 - over : 1)]);
    if (side) w.push([`lap${side}`, k * front * over]);
  }
  if (mid > 0) { for (const pull of w) pull[1] *= 1 - mid; w.push(['between', mid]); }
  return { p, n: [q.n[0], 0, q.n[2]], uv: [0, y], w, on: y > yHip ? [s, a] : undefined };
}

function hanging(t: Cutter, cloth: Cloth, top: number, hem: (th: number) => number, e: number, cols: number, out: (y: number, th: number) => number, borders: ['free' | 'none', 'free' | 'none']): void {
  const yTop = t.fig.form.level(top).y, R = t.steps(yTop - hem(0), 16);
  const grid = line(R).map((k) => {
    let along = 0, was: V3 | null = null;
    return Array.from({ length: cols + 1 }, (_, j) => {
      const th = (2 * PI * j) / cols, a = th > PI ? th - 2 * PI : th, y = mix(yTop, hem(a), k), q = hung(t, y, a, e, out(y, a));
      if (was) along += hypot(q.p[0] - was[0], q.p[2] - was[2]);
      was = q.p;
      return { ...q, p: [q.p[0], y, q.p[2]] as V3, uv: [along, y] as [number, number] };
    });
  });
  cloth.sheet(grid, { borders: [...borders, 'none', 'none'], thick: 0.0024 });
}

export function skirt(t: Cutter, w: NonNullable<Wear['skirt']>, cloth: Cloth): { hem: number; cover: number } {
  const { form, crotch, waist, leg } = t.fig, top = mix(crotch, waist, 0.9), yTop = form.level(top).y, hem = w.long ? leg.ankle + 0.035 : leg.knee - 0.05;
  const behind = (th: number): number => ramp(0.2, -0.8, cos(th));
  hanging(t, cloth, top, (th) => hem - (w.long ? 0.012 * behind(th) : 0), LAYER.waist, w.pleats ? w.pleats * 7 : 144, (y, th) => {
    if (!w.pleats) {
      const down = ramp(yTop - 0.06, hem, y);
      return 0.001 + (0.034 + 0.024 * behind(th)) * down + 0.0085 * down ** 1.3 * (sin(th * 9 + 0.6) + 0.35 * sin(th * 14 + 2 + y * 4));
    }
    const f = (((th / (2 * PI)) * w.pleats) % 1 + 1) % 1, fold = f < 0.8 ? f / 0.8 : (1 - f) / 0.2, open = ramp(yTop - 0.05, hem, y);
    return (0.0012 + 0.0095 * open) * fold + 0.02 * open;
  }, ['free', 'free']);
  return { hem: hem + 0.09, cover: top };
}

export function necklace(t: Cutter, c: Cloth, e: number): void {
  const { form, neck, waist, under } = t.fig, yN = form.level(neck).y - 0.006, xN = form.level(neck).a;
  for (const [y, wide, size] of [[form.level(mix(waist, under, 0.25)).y, 0.8, 0.0052], [form.level(mix(under, neck, 0.2)).y, 0.94, 0.0046]]) {
    const half = line(40).map((k) => { const a = (k * PI) / 2; return t.front(xN * wide * max(0, cos(a)) ** 0.8, mix(yN, y, sin(a) ** 1.25), e); });
    t.thread(c, [...half, ...mirrored([half])[0].reverse().slice(1)], size * 2.06, size, false);
  }
}

export function scarf(t: Cutter, c: Cloth, e: number): void {
  const { form, neck, neckR, waist, under } = t.fig, ride: Pt['w'] = [['chest', 1]], N = 56, M = 14;
  const base = form.point(neck + 0.004, 0, 0).p, back = form.point(neck + 0.004, PI, 0).p, cy = base[1] + 0.006, cz = (base[2] + back[2]) / 2, rx = neckR + 0.03, rz = (base[2] - back[2]) / 2 + 0.026;
  c.sheet(Array.from({ length: N + 1 }, (_, i) => {
    const a = (i / N) * PI * 2, f = 0.5 + 0.5 * cos(a), m: V3 = [sin(a) * rx, cy - 0.016 * f * f + 0.012 * (1 - f), cz + cos(a) * rz], up = 0.021, out = 0.0125;
    return Array.from({ length: M }, (_, j) => {
      const q = (j / M) * PI * 2, k = 1 + 0.13 * cos(q * 3 + a * 2) + 0.05 * sin(a * 5 + q), n: V3 = [sin(a) * cos(q), sin(q), cos(a) * cos(q)];
      return { p: [m[0] + n[0] * out * k, m[1] + n[1] * up * k, m[2] + n[2] * out * k] as V3, n, uv: [a * rx, (j / M) * 0.1] as [number, number], w: ride };
    });
  }), { tube: true });
  for (const [side, long] of [[1, 0.98], [-1, 0.8]]) {
    const top = cy - 0.01, low = mix(form.level(neck).y, form.level(waist).y, long), wide = min(0.032, form.level(under).a * 0.26), rows = t.steps(top - low, 18), at = (k: number): number => side * mix(neckR * 0.42 + 0.004, form.level(under).a * 0.42, ramp(0, 0.5, k));
    const fold = (u: number, k: number): number => 0.0035 + 0.0028 * cos((u - 0.5) * 15 + side) * (1 - 0.5 * k) + 0.007 * (1 - ramp(0, 0.16, k));
    const half = (k: number): number => wide * mix(0.62, 1, ramp(0, 0.45, k));
    c.sheet(line(rows).map((k) => line(16).map((u) => { const y = mix(top, low, k), x = at(k) + (u * 2 - 1) * half(k); return t.front(x, y, e + fold(u, k), [x, y]); })), { borders: ['none', 'free', 'free', 'free'], thick: 0.002 });
    for (let i = 0; i < 13; i++) { const u = (i + 0.5) / 13, x = at(1) + (u * 2 - 1) * half(1) * 0.97; c.sheet(line(3).map((k) => [-1, 1].map((s) => t.front(x + s * 0.0013 + 0.001 * sin(i * 2.3) * k, low - 0.02 * k, e + fold(u, 1), [x, low - k * 0.02]))), { borders: ['none', 'free', 'free', 'free'], thick: 0.0015 }); }
  }
}

export function neckwear(t: Cutter, w: NonNullable<Wear['neck']>, cloth: Cloth, buttons: Button[], open: ((y: number) => number) | null): void {
  const { form, neck, neckR, waist } = t.fig, size = neckR / 0.068, scale = mix(1, size, 0.75), at = form.point(neck + 0.011, 0, 0.012).p, ride: Pt['w'] = [['chest', 1]];
  const tube = (rows: number, around: number, f: (k: number, a: number) => V3, wide: number): Pt[][] => line(rows).map((k) => {
    const row = Array.from({ length: around }, (_, j) => f(k, (2 * PI * j) / around)), m = row.reduce((s, p) => [s[0] + p[0] / around, s[1] + p[1] / around, s[2] + p[2] / around] as V3, [0, 0, 0] as V3);
    return row.map((p, j) => ({ p, n: [p[0] - m[0], p[1] - m[1], p[2] - m[2]] as V3, uv: [k * wide, (j / around) * 0.08] as [number, number], w: ride }));
  });
  if (w.kind === 'bow') {
    for (const [len, tall, z, tilt, thick] of [[0.05, 0.0225, 0.004, 0.05, 0.0085], [0.054, 0.021, -0.005, -0.1, 0.004]]) {
      t.pair(cloth, tube(12, 22, (k, a) => {
        const h = scale * mix(0.0075, tall, ramp(0, 0.75, k) ** 0.8) * (1 - 0.05 * ramp(0.85, 1, k)), th = scale * (0.0025 + thick * sin(PI * min(1, k * 0.86 + 0.08)) ** 0.8);
        const c = cos(a), s = sin(a), px = Math.sign(c) * abs(c) ** 0.8, x = scale * (0.006 + k * len) + scale * 0.004 * k * (1 - px * px);
        const pleat = 0.0028 * scale * cos(px * 8.5 + 0.5) * exp(-k * 3.2) * Math.sign(s);
        const y = px * h + x * tilt;
        return [at[0] + x, at[1] + y, at[2] + scale * z + s * th + pleat - x * x * 2.6 / scale];
      }, len), { tube: true });
    }
    cloth.sheet(tube(7, 18, (k, a) => {
      const y = scale * 0.0125 * (2 * k - 1), r = scale * 0.0088 * (1 - 0.18 * (2 * k - 1) ** 2 - 0.55 * max(0, abs(2 * k - 1) - 0.86) / 0.14);
      return [at[0] + r * sin(a) * 1.0, at[1] + y, at[2] + scale * 0.004 + r * cos(a) * 0.95 + 0.0007 * cos(a * 9)];
    }, 0.03), { tube: true });
    return;
  }
  if (w.kind === 'cravat') {
    const yT = at[1] + 0.004, yL = form.level(mix(waist, neck, 0.3)).y, half = (k: number): number => scale * mix(0.03, 0.044, sin(PI * min(1, k * 0.8 + 0.1)));
    cloth.sheet(line(t.steps(yT - yL, 20)).map((k) => line(22).map((u) => {
      const x = 2 * u - 1, y = mix(yT, yL, k), pinned = exp(-(((k - 0.2) / 0.16) ** 2)), wide = half(k) * (1 - 0.34 * pinned);
      const full = 0.013 * (1 - x * x) ** 0.6 * (1 - 0.35 * pinned) * ramp(1.05, 0.55, k), pleat = 0.0019 * cos(x * 13 + sin(k * 5)) * (1 - x * x) * exp(-(((k - 0.2) / 0.3) ** 2));
      const flat = open ? ramp(-0.012, -0.002, abs(x) * wide - max(0, open(y))) : 0;
      return t.front(x * wide, y, mix(LAYER.tie + full + pleat, LAYER.shirt + 0.0018, flat), [x * wide * 1.3, y]);
    })), { borders: ['free', 'none', 'free', 'free'], thick: 0.003 });
    if (w.pin !== undefined) buttons.push(t.button(0, mix(yT, yL, 0.2), LAYER.tie + 0.0115, 0.0185, 0xc9a24a), t.button(0, mix(yT, yL, 0.2), LAYER.tie + 0.0145, 0.0145, w.pin));
    return;
  }
  const yT = at[1] - 0.012 * scale, yL = form.level(mix(waist, neck, 0.12)).y;
  const half = (k: number): number => mix(0.0105, 0.0245, k ** 0.85) * scale;
  const out = (k: number, u: number): number => {
    const x = 2 * u - 1;
    return LAYER.tie + 0.0055 * exp(-((k / 0.1) ** 2)) * (1 - x * x) - 0.0026 * exp(-((x / 0.3) ** 2)) * exp(-(((k - 0.03) / 0.12) ** 2)) + 0.0014 * (1 - x * x);
  };
  const bias = (x: number, y: number): [number, number] => [(x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2];
  cloth.sheet(line(t.steps(yT - yL, 18)).map((k) => line(10).map((u) => {
    const x = (2 * u - 1) * half(k), y = mix(yT, yL, k);
    const flat = open ? ramp(-0.012, -0.002, abs(x) - max(0, open(y))) : 0;
    return t.front(x, y, mix(out(k, u), LAYER.shirt + 0.0018, flat), bias(x, y));
  })), { borders: ['none', 'none', 'free', 'free'], thick: 0.0028 });
  if (w.pin !== undefined) buttons.push(t.button(0, mix(yT, yL, 0.4), out(0.4, 0.5) + 0.003, 0.0052, w.pin));
  cloth.sheet(tube(8, 20, (k, a) => {
    const y = scale * mix(0.0125, -0.0165, k), r = scale * mix(0.0175, 0.0105, k ** 0.9) * (1 - 0.6 * max(0, abs(2 * k - 1) - 0.84) / 0.16);
    return [at[0] + r * sin(a) + scale * 0.0012 * (1 - k), at[1] + y + 0.0022 * scale * sin(a) * (1 - k), at[2] - 0.002 + r * cos(a) * 0.62];
  }, 0.03).map((row) => row.map((q) => ({ ...q, uv: bias(-(q.p[0] - at[0]), q.p[1]) }))), { tube: true });
}
