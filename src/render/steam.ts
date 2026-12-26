import { DataTexture, Group, LinearFilter, RGBAFormat, Sprite, SpriteMaterial } from 'three';

/** A soft round puff, thin at its edge. */
let puff: DataTexture | null = null;
function soft(): DataTexture {
  if (puff) return puff;
  const N = 48, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) / (N / 2), a = Math.max(0, 1 - d) ** 2;
    px.set([255, 255, 255, Math.round(255 * a)], (y * N + x) * 4);
  }
  puff = new DataTexture(px, N, N, RGBAFormat);
  puff.magFilter = puff.minFilter = LinearFilter; puff.needsUpdate = true;
  return puff;
}

/** Steam off something hot: a few puffs rising `tall` metres, one after another, growing and thinning out as they go. */
export class Steam {
  readonly group = new Group();
  private puffs: { s: Sprite; m: SpriteMaterial }[];
  constructor(private tall: number, private wide: number, private thick = 0.16, n = 5) {
    this.group.userData.dynamic = true;
    this.puffs = Array.from({ length: n }, () => {
      const m = new SpriteMaterial({ map: soft(), color: 0xf4efe6, transparent: true, opacity: 0, depthWrite: false }), s = new Sprite(m);
      s.castShadow = s.receiveShadow = false; s.raycast = () => {};
      this.group.add(s);
      return { s, m };
    });
  }
  /** `t` is a running clock in seconds; `much` how strongly it steams, 0 to 1; `fast` how quickly it rises. */
  tick(t: number, much: number, fast = 1): void {
    this.group.visible = much > 0.01;
    if (!this.group.visible) return;
    const { tall, wide, thick, puffs } = this;
    puffs.forEach(({ s, m }, i) => {
      const k = (t * 0.42 * fast + i / puffs.length) % 1, q = i * 2.4 + t * 0.5, size = wide * (0.7 + 1.9 * k);
      s.position.set(Math.sin(q + k * 5) * wide * 0.4 * k, tall * k, Math.cos(q * 1.3 + k * 4) * wide * 0.4 * k);
      s.scale.set(size, size * 1.5, 1);
      m.opacity = thick * much * Math.sin(Math.PI * k ** 0.6);
    });
  }
  dispose(): void { for (const { m } of this.puffs) m.dispose(); this.group.removeFromParent(); }
}
