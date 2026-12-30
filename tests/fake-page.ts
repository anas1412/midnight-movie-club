import { vi } from 'vitest';

export class FakeElement extends EventTarget {
  children: unknown[] = [];
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  className = ''; textContent = ''; removed = false;
  constructor(public tag: string) { super(); }
  classList = { toggle: (): void => {} };
  append(...more: unknown[]): void { this.children.push(...more); }
  appendChild(one: unknown): void { this.children.push(one); }
  replaceChildren(...only: unknown[]): void { this.children = only; }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  remove(): void { this.removed = true; }
  get words(): string { return this.textContent + this.children.map((c) => (c as FakeElement).words).join(' '); }
}

export class FakeVideo extends FakeElement {
  static all: FakeVideo[] = [];
  srcObject: unknown = null;
  volume = 1; muted = false; paused = true; ended = false; seeking = false; autoplay = false; playsInline = false; preload = '';
  readyState = 4; currentTime = 0; duration = 600; videoWidth = 0; videoHeight = 0; playbackRate = 1; defaultPlaybackRate = 1; loads = 0;
  seekable = { length: 1, end: (): number => this.duration };
  constructor(tag = 'video') { super(tag); FakeVideo.all.push(this); }
  get src(): string { return this.getAttribute('src') ?? ''; }
  set src(url: string) { this.attributes.set('src', url); }
  async play(): Promise<void> { this.paused = false; }
  pause(): void { this.paused = true; }
  load(): void { this.loads++; }
}

export class FakeFrame extends FakeElement {
  static all: FakeFrame[] = [];
  width = ''; height = ''; src = '';
  told: { event: string; func?: string; args?: unknown[] }[] = [];
  contentWindow = { postMessage: (text: string): void => { this.told.push(JSON.parse(text)); } };
  constructor() { super('iframe'); FakeFrame.all.push(this); }
  orders(func: string): unknown[][] { return this.told.filter((m) => m.func === func).map((m) => m.args!); }
}

export class FakeTrack extends EventTarget {
  enabled = true; stopped = false;
  constructor(public kind: 'audio' | 'video') { super(); }
  stop(): void { this.stopped = true; }
}

export class FakeStream {
  constructor(private tracks: FakeTrack[] = []) {}
  getTracks(): FakeTrack[] { return [...this.tracks]; }
  getAudioTracks(): FakeTrack[] { return this.tracks.filter((t) => t.kind === 'audio'); }
  getVideoTracks(): FakeTrack[] { return this.tracks.filter((t) => t.kind === 'video'); }
  addTrack(t: FakeTrack): void { this.tracks.push(t); }
  removeTrack(t: FakeTrack): void { this.tracks = this.tracks.filter((x) => x !== t); }
}

export function fakePage(): void {
  FakeVideo.all = []; FakeFrame.all = [];
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { createElement: (tag: string) => (tag === 'video' ? new FakeVideo() : tag === 'iframe' ? new FakeFrame() : new FakeElement(tag)) });
}
