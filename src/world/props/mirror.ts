import { CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Matrix4, MeshBasicNodeMaterial, MeshPhysicalMaterial, Path, Shape, ShapeGeometry, TorusGeometry, Vector2, Vector3, Vector4, type Camera, type Material, type Object3D, type WebGPURenderer } from 'three/webgpu';
import { color, reflector, screenUV, uniform, vec2 } from 'three/tsl';
import { cropAround, cropProjection } from '../../render/crop';
import { add, drawn, rbox, turned, type Place } from '../../render/geometry';
import { LAYER, markNoSolid } from '../../render/layers';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';

export interface MirrorProp {
  object: Group;
  /**
   * Whether the glass is drawn, and so reflects (only from inside, below the landing). Call once
   * a frame with the camera the room is drawn with: the reflection sees what it sees.
   */
  setActive(on: boolean, camera: Camera): void;
  /**
   * Builds, in the background, the shaders of everything in `scene` as the reflection draws it:
   * into its own picture, one colour and no multisampling, so not one is the room's own. Left to
   * the first frame the glass shows, they would be built there with the page frozen meanwhile.
   */
  compileAsync(renderer: WebGPURenderer, scene: Object3D, camera: Camera): Promise<void>;
}

/**
 * The dressing mirror: a tall arched glass in a frame of figured walnut and mahogany, down almost to the floor so that shoes show,
 * its edge bevelled and set in brass. It steps in at the shoulders to a fan on top, as good furniture did in 1925,
 * and has a lamp of frosted glass on a bracket at each side, to light whoever stands before it.
 * Origin on the floor at the wall face; faces +Z into the room.
 * `pixels` is the height of the reflected picture.
 */
export function pierGlass(mats: Materials, pixels: number): MirrorProp {
  const g = new Group(), walnut = mats.wood(0x74401f, 0.95), mahogany = mats.wood(PALETTE.mahogany, 0.9), { brass } = mats, { PI } = Math;
  // The glass: straight sides from `foot` to `spring`, then a round arch.
  const R = 0.31, foot = 0.2, spring = 1.74, tall = spring - foot;
  /** A band that follows the glass up one side, over the arch and down the other, from `r0` to `r1` out from its middle. */
  const band = (r0: number, r1: number, low: number): Shape => {
    const p = new Shape();
    p.moveTo(-r1, low - spring); p.lineTo(-r1, 0); p.absarc(0, 0, r1, PI, 0, true); p.lineTo(r1, low - spring);
    p.lineTo(r0, low - spring); p.lineTo(r0, 0); p.absarc(0, 0, r0, 0, PI, false); p.lineTo(-r0, low - spring); p.closePath();
    return p;
  };
  const moulded = (p: Shape, deep: number, ease: number, wood: Material, at: Place): Mesh =>
    add(g, new ExtrudeGeometry(p, { depth: deep - ease, bevelEnabled: true, bevelThickness: ease, bevelSize: ease, bevelOffset: -ease, bevelSegments: 4, curveSegments: 40 }), wood, at) as unknown as Mesh;

  // A board against the wall, stepping in twice above the arch, proud of the wall's own panelling and rail.
  for (const [w, top, z] of [[0.86, 1.98, 0.094], [0.7, 2.13, 0.088], [0.5, 2.21, 0.082]]) add(g, rbox(w, top - 0.1, z, 0.008), mahogany, { y: 0.1 + (top - 0.1) / 2, z: z / 2 });
  for (const [w, top] of [[0.86, 1.98], [0.7, 2.13], [0.5, 2.21]]) add(g, rbox(w + 0.03, 0.022, 0.112, 0.007), walnut, { y: top + 0.004, z: 0.056 });
  // The frame, in three: a broad band of figured walnut, a raised mahogany moulding, and a brass bead against the glass.
  moulded(band(R + 0.03, R + 0.108, 0.14), 0.034, 0.009, walnut, { y: spring, z: 0.092 });
  moulded(band(R, R + 0.036, 0.16), 0.052, 0.012, mahogany, { y: spring, z: 0.092 });
  add(g, rbox(R * 2 + 0.07, 0.045, 0.052, 0.01), mahogany, { y: foot - 0.022, z: 0.118 });
  add(g, new TorusGeometry(R, 0.006, 8, 48, PI), brass, { y: spring, z: 0.143, cast: false });
  for (const s of [-1, 1]) add(g, new CylinderGeometry(0.006, 0.006, tall, 8), brass, { x: s * R, y: (spring + foot) / 2, z: 0.143, cast: false });
  add(g, new CylinderGeometry(0.006, 0.006, R * 2, 8), brass, { y: foot, z: 0.143, rz: PI / 2, cast: false });
  // Brass inlaid along the walnut.
  moulded(band(R + 0.073, R + 0.0785, 0.17), 0.0372, 0.0006, brass, { y: spring, z: 0.092, cast: false });
  // The plinth: two steps, the lower one ebonised.
  add(g, rbox(0.98, 0.07, 0.19, 0.01), mats.wood(PALETTE.soot, 0.9), { y: 0.035, z: 0.095 });
  add(g, rbox(0.92, 0.09, 0.165, 0.012), walnut, { y: 0.112, z: 0.0825 });
  add(g, rbox(0.93, 0.008, 0.172, 0.002), brass, { y: 0.074, z: 0.086, cast: false });

  // The fan on top: seven fluted rays out of a half round, each a little shorter than the one inside it.
  const fan = new Group();
  fan.position.set(0, 2.226, 0.062);
  for (let i = -3; i <= 3; i++) {
    const long = 0.148 - Math.abs(i) * 0.016, ray = new Group();
    ray.rotation.z = -i * 0.42;
    add(ray, turned([[0, 0.03], [0.006, 0.03], [0.0165, long - 0.018], [0.013, long - 0.005], [0, long]], 12).scale(1, 1, 0.5), brass);
    fan.add(ray);
  }
  const heart = new Shape(); heart.absarc(0, 0, 0.044, 0, PI, false); heart.closePath();
  add(fan, new ExtrudeGeometry(heart, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 2, curveSegments: 24 }), mahogany, { z: -0.011 });
  add(fan, new TorusGeometry(0.043, 0.0045, 8, 28, PI), brass, { z: 0.014, cast: false });
  g.add(fan);

  // The lamps: a brass back plate and a curved arm, and a tulip of frosted glass.
  const frosted = mats.glow(0xffe0b0, 1.15);
  for (const s of [-1, 1]) {
    const x = s * (R + 0.07), y = 1.5;
    add(g, turned([[0, 0], [0.026, 0.001], [0.03, 0.005], [0.022, 0.011], [0.012, 0.014], [0, 0.016]], 24).scale(1, 1, 1.7), brass, { x, y, z: 0.126, rx: PI / 2, cast: false });
    const arm = new CatmullRomCurve3([[0, 0, 0.13], [0, -0.012, 0.17], [0, -0.012, 0.205], [0, 0.02, 0.222]].map(([u, v, w]) => new Vector3(x + u, y + v, w)));
    add(g, drawn(arm, new Vector3(1, 0, 0), () => 0.0058, 18, 8), brass, { cast: false });
    add(g, turned([[0, 0], [0.008, 0], [0.02, 0.012], [0.024, 0.024], [0.02, 0.028], [0, 0.028]], 20), brass, { x, y: y + 0.014, z: 0.222, cast: false });
    add(g, turned([[0.018, 0], [0.028, 0.012], [0.034, 0.036], [0.033, 0.062], [0.038, 0.088], [0.0365, 0.089], [0.031, 0.063], [0.032, 0.037], [0.026, 0.014], [0, 0.006]], 28), frosted, { x, y: y + 0.04, z: 0.222, cast: false, receive: false });
  }

  // The glass itself, a true reflection of the room. Old silvering: a little warm, a little dim.
  const pane = new Shape();
  pane.moveTo(-R, foot); pane.lineTo(R, foot); pane.lineTo(R, spring);
  pane.absarc(0, spring, R, 0, Math.PI, false);
  pane.closePath();
  // The reflection is one more drawing of the whole room: once a frame (bounces: false makes it a
  // per-frame update, not one for every pass that draws the glass), and only while the glass is drawn.
  // It is `pixels` tall for the whole window, however finely that is drawn.
  const reflection = reflector({ bounces: false, generateMipmaps: false, samples: 0 });
  const base = reflection.reflector;
  // The reflection is drawn only where the glass is in the picture. three's draws it for the whole
  // window, and all of the house and guests in it, though the glass is a sliver of that from across the
  // hall. Drawn through the crop round the glass, what the glass cannot show is out of view and left out;
  // the picture is smaller by as much, so the reflection is just as sharp.
  const crop = { x: 0, y: 0, w: 1, h: 1 }, part = uniform(new Vector4(0, 0, 1, 1)), size = new Vector2(), whole = new Matrix4();
  const corners = [[-R, foot], [R, foot], [R, spring + R], [-R, spring + R]].map(([x, y]) => ({ x, y, at: new Vector3() }));
  reflection.uvNode = vec2(part.x.add(part.z).sub(screenUV.x), screenUV.y.sub(part.y)).div(part.zw);
  (base as unknown as { _updateResolution(target: { setSize(w: number, h: number): void }, renderer: WebGPURenderer): void })._updateResolution = (target, renderer) => {
    renderer.getDrawingBufferSize(size);
    size.multiplyScalar(Math.min(1, pixels / Math.max(1, size.y)));
    target.setSize(Math.max(1, Math.round(size.x * crop.w)), Math.max(1, Math.round(size.y * crop.h)));
  };
  const drawReflection = base.updateBefore.bind(base);
  base.updateBefore = (frame) => {
    const camera = frame.camera!;
    cropAround(corners.map((c) => glass.localToWorld(c.at.set(c.x, c.y, 0))), camera, crop);
    part.value.set(crop.x, crop.y, crop.w, crop.h);
    // The reflection takes its lens from the camera it is seen by.
    whole.copy(camera.projectionMatrix);
    cropProjection(camera.projectionMatrix, crop);
    try {
      return drawReflection(frame);
    } finally {
      camera.projectionMatrix.copy(whole);
    }
  };
  const glass = new Mesh(new ShapeGeometry(pane, 28), new MeshBasicNodeMaterial({ colorNode: reflection.mul(color(0x8f8a80)) }));
  glass.position.z = 0.121;
  // The glass's own plane is the mirror's: the reflector's target faces +Z with it.
  glass.add(reflection.target);
  // It casts no shadow.
  glass.castShadow = false;
  // Dark until setActive says the hall is in view: a drawn glass draws the whole house again.
  glass.visible = false;
  glass.userData.drawsAScene = true;
  // The bevel round its edge catches the light a little differently.
  const BEVEL = 0.022, slope = new Shape();
  slope.moveTo(-R, foot); slope.lineTo(R, foot); slope.lineTo(R, spring); slope.absarc(0, spring, R, 0, Math.PI, false); slope.closePath();
  const flat = new Path();
  flat.moveTo(-R + BEVEL, foot + BEVEL); flat.lineTo(-R + BEVEL, spring); flat.absarc(0, spring, R - BEVEL, Math.PI, 0, true); flat.lineTo(R - BEVEL, foot + BEVEL); flat.closePath();
  slope.holes.push(flat);
  markNoSolid(add(g, new ShapeGeometry(slope, 40), new MeshPhysicalMaterial({ color: 0xe8efe9, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0.4, envMapIntensity: 1.4, depthWrite: false }), { z: 0.1235, cast: false, receive: false }));
  // Kept out of the merge of still meshes: it carries its own shader.
  const holder = new Group();
  holder.userData.dynamic = true;
  holder.add(glass);
  g.add(holder);

  /** The reflection's camera draws every layer the room's camera does, and the player's own guest when that one does not. */
  const reflected = (camera: Camera): Camera => {
    const view = base.getVirtualCamera(camera);
    view.layers.mask = camera.layers.mask;
    view.layers.enable(LAYER.REFLECTED);
    return view;
  };
  return {
    object: g,
    setActive(on, camera) {
      glass.visible = on;
      if (on) reflected(camera);
    },
    async compileAsync(renderer, scene, camera) {
      // As the reflection draws (above): its camera and picture, no extra outputs, and the glass itself left out.
      const view = reflected(camera);
      const target = base.getRenderTarget(view);
      const target0 = renderer.getRenderTarget(), mrt0 = renderer.getMRT(), shown = glass.visible;
      glass.visible = false;
      renderer.setMRT(null);
      renderer.setRenderTarget(target);
      try {
        await renderer.compileAsync(scene, view);
      } finally {
        renderer.setRenderTarget(target0);
        renderer.setMRT(mrt0);
        glass.visible = shown;
      }
    },
  };
}
