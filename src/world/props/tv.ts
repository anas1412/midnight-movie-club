import { CanvasTexture, Group, MeshBasicMaterial, MeshBasicNodeMaterial, Mesh, NearestFilter, NoBlending, ShapeGeometry, Shape, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { abs, clamp, float, Fn, length, max, mix, sin, smoothstep, step, uniform, uv as screenUv, vec2, vec3, vec4 } from 'three/tsl';
import { add, frame, rbox, turned } from '../../render/geometry';
import { pad } from '../../render/upholstery';
import { opensWindow } from '../../render/window';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

/** The middle of the picture, above the floor. */
const SCREEN_Y = 0.755;

export interface TvProp extends Prop {
  /** Redraws the static. `level` 0..1 is the tube's brightness. */
  flicker(level: number): void;
  /** How far the set is switched on: 0 is a dark tube, 1 the full live picture. In between it opens or shuts like an old tube. */
  setPower(power: number, time: number): void;
  /** The screen's corners in the world: top-left, top-right, bottom-right, bottom-left as a viewer sees them. */
  corners(): Vector3[];
  /** Turns a channel knob one stop: 0 is the right knob (forward), 1 the left (back). */
  turnKnob(which: 0 | 1): void;
  /** Shows the music programme: bars that bounce with the tune. `pulse` 0..1 is how fresh the beat is. */
  programme(level: number, time: number, pulse: number): void;
}

/**
 * A console television of the kind first sold in the 1930s: a walnut cabinet with round shoulders, the
 * tube in a brass surround, two knobs under it, and the loudspeaker behind wooden fins. Faces +Z.
 */
export function tv(mats: Materials): TvProp {
  const g = new Group();
  const wood = mats.wood(PALETTE.oak, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), brass = mats.brass;
  // The cabinet, its shoulders rounded, between two darker cheeks; the plinth is set back under it.
  add(g, rbox(0.94, 0.07, 0.4, 0.01), mats.wood(PALETTE.soot, 0.6), { y: 0.035 });
  add(g, pad(0.96, 1.0, 0.46, 0.07, 0, undefined, 1, 0.4), wood, { y: 0.565 });
  for (const s of [-1, 1]) {
    add(g, pad(0.075, 0.95, 0.5, 0.034, 0, undefined, 1, 0.4), dark, { x: s * 0.462, y: 0.54 });
    // Three brass lines run up each cheek.
    for (const i of [-1, 0, 1]) add(g, rbox(0.004, 0.8, 0.003, 0.001), brass, { x: s * 0.462 + i * 0.013, y: 0.53, z: 0.2505, cast: false });
  }
  add(g, rbox(0.7, 0.55, 0.03, 0.02), mats.bakelite, { y: SCREEN_Y, z: 0.222 });
  add(g, frame(0.665, 0.515, [[0.024, 0.0], [0.022, 0.012], [0.012, 0.018], [0.002, 0.012], [0, 0.0]]), brass, { y: SCREEN_Y, z: 0.232, cast: false });

  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  const tex = new CanvasTexture(canvas);
  tex.magFilter = NearestFilter; tex.colorSpace = SRGBColorSpace;
  const tube = new MeshBasicMaterial({ map: tex });
  // The picture: a 4:3 rectangle with the soft corners of an old tube, set in the dark surround.
  const SW = 0.6, SH = 0.45, r = 0.045;
  const face = new Shape();
  face.moveTo(-SW / 2 + r, -SH / 2);
  face.lineTo(SW / 2 - r, -SH / 2); face.quadraticCurveTo(SW / 2, -SH / 2, SW / 2, -SH / 2 + r);
  face.lineTo(SW / 2, SH / 2 - r); face.quadraticCurveTo(SW / 2, SH / 2, SW / 2 - r, SH / 2);
  face.lineTo(-SW / 2 + r, SH / 2); face.quadraticCurveTo(-SW / 2, SH / 2, -SW / 2, SH / 2 - r);
  face.lineTo(-SW / 2, -SH / 2 + r); face.quadraticCurveTo(-SW / 2, -SH / 2, -SW / 2 + r, -SH / 2);
  const glass = new ShapeGeometry(face, 6);
  // Stretch the picture over the whole face, corner to corner.
  const at = glass.getAttribute('position'), uv = glass.getAttribute('uv');
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / SW + 0.5, at.getY(i) / SH + 0.5);
  add(g, glass, tube, { y: SCREEN_Y, z: 0.239, cast: false });
  // The live picture is not drawn by the game: this pane leaves the canvas empty where the
  // picture should be, and the player behind the canvas shows through. Anything nearer the
  // camera still covers it. What the pane does draw is the tube itself: scan lines, dark
  // corners, and the way an old set opens from a bright line and shuts down to a dot.
  const power = uniform(0), time = uniform(0);
  const paneMat = new MeshBasicNodeMaterial({ blending: NoBlending });
  // How much of the picture behind is covered (1 hides it), and the tube's own glow.
  const phosphor = Fn(() => {
    const c = screenUv().sub(0.5);
    // Switching on: a line spreads across the tube, then opens up and down.
    const wide = clamp(power.div(0.3), 0, 1);
    const tall = smoothstep(0, 1, clamp(power.sub(0.25).div(0.75), 0, 1));
    const half = vec2(wide.mul(0.5), max(0.006, tall.mul(0.5)));
    const inside = step(abs(c.x), half.x).mul(step(abs(c.y), half.y)).mul(step(0.001, power));
    // How much of the picture behind is covered: 1 hides it.
    const lines = sin(screenUv().y.mul(Math.PI * 2 * 110)).mul(0.5).add(0.5).mul(0.16);
    const roll = sin(screenUv().y.mul(5).sub(time.mul(1.3))).mul(0.5).add(0.5).mul(0.05);
    const corner = smoothstep(0.34, 0.74, length(c.mul(vec2(1, 1.12)))).mul(0.55);
    // The phosphor burns white while the picture is squeezed thin.
    const flash = inside.mul(float(1).sub(tall).pow(2));
    const cover = max(mix(1, clamp(lines.add(roll).add(corner), 0, 1), inside), flash);
    return vec4(vec3(1, 0.97, 0.9).mul(flash).mul(1.5), cover);
  })().toVar('phosphor');
  // Where the tube does not cover it, the film behind the canvas shows through.
  paneMat.outputNode = opensWindow(phosphor.rgb, float(1).sub(phosphor.a));
  const pane = new Mesh(glass, paneMat);
  pane.position.set(0, SCREEN_Y, 0.2405);
  // Kept out of the merge of still meshes.
  pane.userData.dynamic = true;
  g.add(pane);

  // The loudspeaker: gold cloth behind five fins, and a rail across the middle of the front.
  add(g, rbox(0.7, 0.27, 0.01, 0.004), mats.felt(PALETTE.mustard), { y: 0.235, z: 0.227, cast: false });
  for (let i = -3; i <= 3; i++) add(g, pad(0.03, 0.3, 0.036, 0.0145, 0, undefined, 1, 0.3), dark, { x: i * 0.098, y: 0.235, z: 0.236 });
  for (const y of [0.09, 0.38]) add(g, rbox(0.75, 0.022, 0.03, 0.008), dark, { y, z: 0.238 });
  add(g, rbox(0.11, 0.022, 0.004, 0.001), brass, { y: 0.44, z: 0.232, cast: false });
  const knob = turned([[0, 0], [0.04, 0], [0.042, 0.012], [0.03, 0.03], [0, 0.032]], 16);
  // The two knobs change channel: the right one forward, the left one back. They turn, so they stay out of the merge.
  const knobs = [0.24, -0.24].map((x) => {
    const k = add(g, knob, mats.brass, { x, y: 0.44, z: 0.232, rx: Math.PI / 2 });
    k.userData.dynamic = true;
    // A pointer line across the face, so a turn can be seen on a round knob.
    add(k, rbox(0.008, 0.004, 0.05, 0.002), mats.bakelite, { y: 0.033, cast: false });
    return k;
  });

  const image = ctx.createImageData(64, 48);
  return {
    object: g,
    boxes: [{ x: 0, z: 0, w: 1.06, d: 0.56, h: 1.07 }],
    seats: [],
    turnKnob(which: 0 | 1) {
      // A click round to the next stop, an eighth of a turn.
      knobs[which].rotation.y += (which === 0 ? -1 : 1) * Math.PI / 4;
    },
    setPower(on: number, now: number) { power.value = on; time.value = now; },
    corners: () => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => pane.localToWorld(new Vector3(x * SW / 2, y * SH / 2, 0))),
    programme(level: number, time: number, pulse: number) {
      ctx.fillStyle = '#10131c'; ctx.fillRect(0, 0, 64, 48);
      for (let i = 0; i < 9; i++) {
        const h = 6 + (14 + 12 * pulse) * (0.5 + 0.5 * Math.sin(time * (2.1 + i * 0.37) + i * 1.7));
        ctx.fillStyle = i % 3 === 0 ? '#e9b45a' : '#cfc7b2';
        ctx.fillRect(5 + i * 6, 42 - h, 4, h);
      }
      // A little snow over the picture: it is still an old set.
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      for (let i = 0; i < 40; i++) ctx.fillRect(Math.random() * 64, Math.random() * 48, 1, 1);
      tex.needsUpdate = true;
      tube.color.setScalar(0.05 + 1.5 * level);
    },
    flicker(level: number) {
      const d = image.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() * 190 + 40;
        d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.9; d[i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      tex.needsUpdate = true;
      tube.color.setScalar(0.05 + 1.5 * level);
    },
  };
}
