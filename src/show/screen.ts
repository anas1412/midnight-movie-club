import { CanvasTexture, CylinderGeometry, Group, NoBlending, PlaneGeometry, SpotLight, SRGBColorSpace, Vector3, VideoTexture } from 'three';
import { MeshStandardNodeMaterial, type WebGPURenderer } from 'three/webgpu';
import { float, mix, output, uniform, vec4 } from 'three/tsl';
import { opensWindow, SCREEN_MARK } from '../render/window';
import { contain, type ScreenShare } from './share';
import { FilmColour } from './tint';
import { add, rbox } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { mergeStatic } from '../render/merge';

export const SCREEN = { width: 3.8, height: 2.1375, y: 1.74 };

export interface ShowScreen {
  object: Group;
  /** Advances the reel. `level` 0..1 fades the picture and its light in. */
  update(time: number, level: number): void;
  /** Shows a shared screen in place of the test reel; `null` brings the reel back. */
  setSource(share: ScreenShare | null): void;
  /** Opens the screen onto a player lying behind the page's canvas (show/stage.ts), in place of a picture painted on it. */
  setOpen(open: boolean): void;
  /** The screen's corners in the world: top-left, top-right, bottom-right, bottom-left. */
  corners(): Vector3[];
  /** Width and height of the picture as shown right now, in metres. */
  pictureSize(): { w: number; h: number };
  /** The picture itself, untouched: the shared video, or the reel's canvas. */
  media(): HTMLVideoElement | HTMLCanvasElement;
  /** Hides the screen's own frame, leaving only the picture. */
  setBare(bare: boolean): void;
  /** The light the picture throws on the room; out of the scene while the screen is dark. */
  readonly spill: SpotLight;
}

/** A roll-down projection screen with a built-in test reel. Origin on the floor at the wall face; faces +Z. */
export function showScreen(mats: Materials, renderer: WebGPURenderer): ShowScreen {
  const g = new Group();
  const { width: W, height: H, y: Y } = SCREEN;
  // The cloth hangs clear of the wall's panelling and rail, which stand up to 0.055 off the wall.
  // Level with them, the two fought for the same pixels along the bottom edge.
  add(g, rbox(W + 0.3, 0.12, 0.12, 0.03), mats.wood(0x1b1410, 0.6), { y: Y + H / 2 + 0.13, z: 0.07 });
  add(g, new PlaneGeometry(W + 0.12, H + 0.14), mats.felt(0x12100e), { y: Y, z: 0.066, cast: false });
  add(g, new CylinderGeometry(0.022, 0.022, W + 0.2, 12), mats.iron, { y: Y - H / 2 - 0.085, z: 0.072, rz: Math.PI / 2 });

  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 360;
  const ctx = canvas.getContext('2d')!;
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  // A matte white screen: it shows the room's light when idle and the film when the projector runs.
  // Its alpha marks it so the post chain leaves its cloth out of the glow. It must not blend.
  const film = new MeshStandardNodeMaterial({ color: 0xcfcabd, roughness: 0.95, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, blending: NoBlending });
  film.opacityNode = float(SCREEN_MARK);
  // Always part of its shader, so that opening it builds nothing while the house is running.
  const open = uniform(0);
  film.outputNode = mix(vec4(output.rgb, SCREEN_MARK), opensWindow(output.rgb, float(1)), open);

  // The screen lights the room in front of it.
  const spill = new SpotLight(0xdfe6ff, 0, 9, 1.15, 1, 1.3);
  spill.position.set(0, Y, 0.3);
  spill.target.position.set(0, 0.6, 4);
  g.add(spill, spill.target);

  mergeStatic(g);
  // Added after the merge: this one changes shape to fit whatever is shared.
  const picture = add(g, new PlaneGeometry(W, H), film, { y: Y, z: 0.072, cast: false });
  let behind = false, share: ScreenShare | null = null, live: VideoTexture | null = null;
  const colour = new FilmColour(renderer);

  let lastFrame = -1, lastLevel = 0;
  const draw = (time: number): void => {
    const frame = Math.floor(time * 12);
    if (frame === lastFrame) return;
    lastFrame = frame;
    const count = 9 - (Math.floor(time) % 10);
    ctx.fillStyle = '#3d3a34'; ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = '#d9d2bf'; ctx.lineWidth = 3;
    for (const r of [150, 120]) { ctx.beginPath(); ctx.arc(320, 180, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 180); ctx.lineTo(640, 180); ctx.moveTo(320, 0); ctx.lineTo(320, 360); ctx.stroke();
    ctx.fillStyle = 'rgba(217,210,191,.16)';
    ctx.beginPath(); ctx.moveTo(320, 180); ctx.arc(320, 180, 150, -Math.PI / 2, -Math.PI / 2 + (time % 1) * Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8e0cc'; ctx.font = '700 190px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(count), 320, 192);
    ctx.fillStyle = 'rgba(240,235,220,.35)';
    for (let i = 0; i < 5; i++) ctx.fillRect(Math.random() * 640, 0, 1, 360 * Math.random());
    tex.needsUpdate = true;
  };

  return {
    object: g,
    spill,
    setOpen(on) { behind = on; },
    corners() {
      g.updateWorldMatrix(true, false);
      return ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, y]) => new Vector3((x * W) / 2, Y + (y * H) / 2, 0.072).applyMatrix4(g.matrixWorld));
    },
    pictureSize: () => ({ w: W * picture.scale.x, h: H * picture.scale.y }),
    media: () => share?.video ?? canvas,
    setBare(bare) {
      for (const child of g.children) if (child !== picture && child !== spill && child !== spill.target) child.visible = !bare;
    },
    setSource(next) {
      share = next;
      live?.dispose();
      live = next ? new VideoTexture(next.video) : null;
      if (live) live.colorSpace = SRGBColorSpace;
      film.emissiveMap = live ?? tex;
      film.needsUpdate = true;
      if (!next) { picture.scale.set(1, 1, 1); spill.color.set(0xdfe6ff); }
    },
    update(time, level) {
      open.value = behind && !share ? level : 0;
      if (share) {
        if (live && share.aspect) colour.update(live, time);
        // The whole picture, uncropped; the dark felt behind shows as the bars.
        const fit = contain(share.aspect || W / H, W / H);
        picture.scale.set(fit.x, fit.y, 1);
        const t = colour.value;
        spill.color.setRGB(0.25 + t.r, 0.25 + t.g, 0.25 + t.b);
      } else if (level > 0.01 && !behind) draw(time);
      // Whatever was on has ended and the lights are coming up: the screen is blank, the reel is only for waiting.
      const over = !share && !behind && level < lastLevel;
      lastLevel = level;
      // Only the reel flickers: a shared picture is shown steady.
      const flicker = share || behind ? 1 : 0.94 + 0.06 * Math.sin(time * 71) * Math.sin(time * 13);
      film.emissiveIntensity = over ? 0 : 1.05 * level * flicker;
      film.color.setScalar(0.62 * (1 - level));
      // Enough to pick the audience out of the dark, not enough to light the room.
      // Dimmed, never hidden: a hidden light changes the count of lights, and with it the shader
      // of every surface in the house (world/lights.ts). A dark one costs a few sums a pixel.
      spill.intensity = 6 * level * flicker;
    },
  };
}
