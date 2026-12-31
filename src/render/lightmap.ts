import {
  ClampToEdgeWrapping, Color, DataTexture, DoubleSide, FloatType, HalfFloatType, IrradianceNode, LinearFilter, MeshLambertNodeMaterial,
  OrthographicCamera, RenderTarget, RGBAFormat, type Light, type Material, type Mesh, type Node, type NodeBuilder, type NodeMaterial, type Object3D, type Scene, Vector2, WebGPUCoordinateSystem, type WebGPURenderer,
} from 'three/webgpu';
import { lights, normalize, normalViewGeometry, texture, uniform, uv, vec3, vec4 } from 'three/tsl';
import { DataUtils } from 'three';
import { letGo } from './once';
import { flatten, unwrap, PAD, type Atlas } from './lightmap-uv';
import { wearJoined } from './weld';
import type { LightDone, LightJob } from './light-work';

export const dimmer = uniform(1);

export const DENSITY = { hall: 16, cinema: 16, street: 10, beyond: 3 } as const;
export type RoomName = keyof typeof DENSITY;

export interface LightRoom {
  name: RoomName;
  meshes: Mesh[];
  atlas: Atlas;
}

function bakeable(m: Mesh): boolean {
  const mat = m.material as Material & { isMeshStandardMaterial?: boolean; isMeshStandardNodeMaterial?: boolean };
  if (!m.isMesh || Array.isArray(m.material) || 'isSkinnedMesh' in m || 'isInstancedMesh' in m) return false;
  if (!(mat.isMeshStandardMaterial || mat.isMeshStandardNodeMaterial) || mat.transparent || m.geometry.index) return false;
  for (let o: Object3D | null = m; o; o = o.parent) if (o.userData.dynamic || o.userData.noSolid) return false;
  return true;
}

const bakeables = (roots: Object3D[]): Mesh[] => {
  const meshes: Mesh[] = [];
  for (const root of roots) root.traverse((o) => { if (bakeable(o as Mesh)) meshes.push(o as Mesh); });
  return meshes;
};
const detailOf = (m: Mesh): number => (m.material as Material).userData.lightDetail ?? 1;

export function prepareRoom(name: RoomName, roots: Object3D[]): LightRoom {
  const meshes = bakeables(roots);
  return { name, meshes, atlas: unwrap(meshes, DENSITY[name], undefined, detailOf) };
}

export async function prepareAway(name: RoomName, roots: Object3D[], away: (job: LightJob) => Promise<LightDone>): Promise<LightRoom> {
  const meshes = bakeables(roots), sides = meshes.map(({ geometry }) => Object.fromEntries(Object.entries(geometry.attributes).map(([is, a]) => [is, { array: a.array as Float32Array, itemSize: a.itemSize }])));
  const { atlas, joined } = await away({ shapes: flatten(meshes, detailOf), density: DENSITY[name], sides });
  meshes.forEach((m, i) => wearJoined(m.geometry, joined[i]));
  return { name, meshes, atlas };
}

const BAKE_LAYER = 3;

class AtlasPaint extends MeshLambertNodeMaterial {
  readonly shift = uniform(new Vector2());
  override setupVertex(builder: NodeBuilder): Node {
    super.setupVertex(builder);
    const at = uv(1).add(this.shift);
    const up = builder.renderer.coordinateSystem === WebGPUCoordinateSystem ? -1 : 1;
    return vec4(at.x.mul(2).sub(1), at.y.mul(2).sub(1).mul(up), 0, 1);
  }
}

const SAMPLES = [-1 / 3, 0, 1 / 3];

async function drawAtlas(renderer: WebGPURenderer, scene: Scene, room: LightRoom): Promise<Float32Array> {
  const { width, height } = room.atlas;
  const paint = new AtlasPaint({ side: DoubleSide });
  paint.normalNode = normalize(normalViewGeometry);
  const target = new RenderTarget(width, height, { type: FloatType, format: RGBAFormat, depthBuffer: false });
  const camera = new OrthographicCamera();
  camera.layers.set(BAKE_LAYER);
  const kept = room.meshes.map((m) => ({ m, material: m.material, culled: m.frustumCulled }));
  for (const m of room.meshes) { m.material = paint; m.frustumCulled = false; m.layers.enable(BAKE_LAYER); }
  const clear = renderer.getClearColor(new Color()), clearAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(target);
  try {
    renderer.render(scene, camera);
    const sum = new Float32Array(width * height * 4);
    for (const x of SAMPLES) for (const y of SAMPLES) {
      paint.shift.value.set(x / width, y / height);
      renderer.render(scene, camera);
      const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height) as Float32Array;
      for (let i = 0; i < sum.length; i += 4) if (px[i + 3] > 0.5) { for (let c = 0; c < 3; c++) sum[i + c] += px[i + c]; sum[i + 3]++; }
    }
    for (let i = 0; i < sum.length; i += 4) { const n = sum[i + 3]; if (n) { for (let c = 0; c < 3; c++) sum[i + c] /= n; sum[i + 3] = 1; } }
    return sum;
  } finally {
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, clearAlpha);
    for (const { m, material, culled } of kept) { m.material = material; m.frustumCulled = culled; m.layers.disable(BAKE_LAYER); }
    target.dispose();
    paint.dispose();
  }
}

function dilate(px: Float32Array, covered: Uint8Array, w: number, h: number, steps: number): void {
  for (let s = 0; s < steps; s++) {
    const grow: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (covered[i]) continue;
        const sum = [0, 0, 0, 0];
        let n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !covered[ny * w + nx]) continue;
          for (let c = 0; c < 4; c++) sum[c] += px[(ny * w + nx) * 4 + c];
          n++;
        }
        if (n) { for (let c = 0; c < 4; c++) px[i * 4 + c] = sum[c] / n; grow.push(i); }
      }
    }
    for (const i of grow) covered[i] = 1;
  }
}

function unlit({ meshes, atlas: { width: w, height: h } }: LightRoom, covered: Uint8Array): number {
  let n = 0;
  for (const m of meshes) {
    const at = m.geometry.getAttribute('uv1');
    for (let t = 0; t < at.count; t += 3) {
      const x = (at.getX(t) + at.getX(t + 1) + at.getX(t + 2)) / 3, y = (at.getY(t) + at.getY(t + 1) + at.getY(t + 2)) / 3;
      if (!covered[Math.floor(y * h) * w + Math.floor(x * w)]) n++;
    }
  }
  return n;
}

const SHADOWS_AT_ONCE = 3;

export interface BakeLights {
  all: Light[];
  fixed: BakeLight[];
  dimmable: BakeLight[];
}
export interface BakeLight { light: Light; intensity: number; shadow?: boolean }

async function nextFrame(renderer: WebGPURenderer): Promise<void> {
  const was = renderer.info.frame;
  while (renderer.info.frame === was) await new Promise((done) => requestAnimationFrame(done));
}

export async function bakeRoom(renderer: WebGPURenderer, scene: Scene, room: LightRoom, set: BakeLights): Promise<ArrayBuffer> {
  const shadowOf = (l: Light): { autoUpdate: boolean; camera: Object3D } | undefined => (l as Light & { shadow?: { autoUpdate: boolean; camera: Object3D } }).shadow;
  const was = set.all.map((l) => ({ l, intensity: l.intensity, cast: l.castShadow, auto: shadowOf(l)?.autoUpdate, sees: shadowOf(l)?.camera.layers.mask }));
  const { environment, environmentNode } = scene;
  scene.environment = scene.environmentNode = null;
  for (const l of set.all) l.layers.enable(BAKE_LAYER);
  const pass = async (on: BakeLight[]): Promise<Float32Array | null> => {
    let sum: Float32Array | null = null;
    const casting = on.filter((l) => l.shadow !== false), plain = on.filter((l) => l.shadow === false);
    const groups = plain.length ? [plain] : [];
    for (let i = 0; i < casting.length; i += SHADOWS_AT_ONCE) groups.push(casting.slice(i, i + SHADOWS_AT_ONCE));
    for (const some of groups) {
      const lit = await draw(some);
      if (!sum) sum = lit; else for (let i = 0; i < lit.length; i++) if (i % 4 !== 3) sum[i] += lit[i];
    }
    return sum;
  };
  const draw = async (on: BakeLight[]): Promise<Float32Array> => {
    for (const l of set.all) { l.intensity = 0; l.castShadow = false; }
    for (const { light, intensity, shadow: casts = true } of on) {
      light.intensity = intensity;
      light.castShadow = casts;
      const shadow = shadowOf(light);
      if (shadow) { shadow.camera.layers.mask = 0b11; shadow.autoUpdate = true; }
    }
    await nextFrame(renderer);
    return drawAtlas(renderer, scene, room);
  };
  let fixed: Float32Array | null, dimmable: Float32Array | null;
  try {
    fixed = await pass(set.fixed);
    dimmable = await pass(set.dimmable);
  } finally {
    for (const { l, intensity, cast, auto, sees } of was) {
      l.intensity = intensity; l.castShadow = cast; l.layers.disable(BAKE_LAYER);
      const shadow = shadowOf(l);
      if (shadow) { shadow.autoUpdate = auto!; shadow.camera.layers.mask = sees!; }
    }
    scene.environment = environment;
    scene.environmentNode = environmentNode;
  }
  const { width: w, height: h } = room.atlas;
  const tone = set.dimmable[0]?.light.color ?? new Color(1, 1, 1);
  const toneDot = tone.r * tone.r + tone.g * tone.g + tone.b * tone.b;
  const px = new Float32Array(w * h * 4), covered = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    covered[i] = (fixed?.[i * 4 + 3] ?? 0) > 0.5 || (dimmable?.[i * 4 + 3] ?? 0) > 0.5 ? 1 : 0;
    for (let c = 0; c < 3; c++) px[i * 4 + c] = (fixed?.[i * 4 + c] ?? 0) * Math.PI;
    if (dimmable) px[i * 4 + 3] = (dimmable[i * 4] * tone.r + dimmable[i * 4 + 1] * tone.g + dimmable[i * 4 + 2] * tone.b) * Math.PI / toneDot;
  }
  let surfaces = 0, brightest = 0;
  for (let i = 0; i < w * h; i++) { surfaces += covered[i]; brightest = Math.max(brightest, px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]); }
  console.info('[bake]', room.name, `${room.meshes.length} meshes, ${surfaces} of ${w * h} texels on a surface, brightest ${brightest.toFixed(3)}`);
  dilate(px, covered, w, h, PAD + 1);
  console.info('[bake]', room.name, `${unlit(room, covered)} faces with no light of their own`);
  const half = new Uint16Array(px.length);
  for (let i = 0; i < px.length; i++) half[i] = (DataUtils.toHalfFloat(px[i]) + 8) & 0xfff0;
  const head = new TextEncoder().encode(JSON.stringify({ version: 1, key: room.atlas.key, width: w, height: h, tone: [tone.r, tone.g, tone.b] }));
  const headBytes = Math.ceil((head.length + 4) / 8) * 8;
  const out = new Uint8Array(headBytes + half.byteLength);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  out.set(new Uint8Array(half.buffer), headBytes);
  return new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}

export async function useBakedLight(renderer: WebGPURenderer, room: LightRoom, url: string, live: Light[]): Promise<boolean> {
  const res = await fetch(url);
  if (!res.ok || !res.body) return false;
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { version: number; key: string; width: number; height: number; tone: [number, number, number] };
  if (head.version !== 1 || head.key !== room.atlas.key) return false;
  const data = new Uint16Array(buf, Math.ceil((len + 4) / 8) * 8, head.width * head.height * 4);
  const map = new DataTexture(data, head.width, head.height, RGBAFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  letGo(map);
  const texel = texture(map, uv(1));
  const light = texel.rgb.add(vec3(...head.tone).mul(texel.a).mul(dimmer));
  const liveLights = lights(live);
  const copies = new Map<Material, NodeMaterial>();
  for (const m of room.meshes) {
    const from = m.material as Material;
    let copy = copies.get(from);
    if (!copy) {
      copy = renderer.library.fromMaterial(from.clone()) as NodeMaterial;
      copy.lightsNode = liveLights;
      copy.setupLightMap = () => new IrradianceNode(light);
      const key = copy.customProgramCacheKey.bind(copy);
      copy.customProgramCacheKey = () => `${key()}:${map.uuid}`;
      copies.set(from, copy);
    }
    m.material = copy;
  }
  return true;
}
