const STALL = 8000;

export function loudnessAt(distance: number): number {
  return Math.min(1, 2.2 / (1 + Math.max(0, distance)));
}

const W = 320, H = 180;

export class Tube {
  private layer: HTMLElement;
  private frame: HTMLIFrameElement | null = null;
  private volume = -1;
  private wanted = false;
  private playerState = -1;
  time = -1;
  private lastTime = -1;
  private movedAt = 0;
  private nudged = false;
  private heard = false;
  private reloads = 0;
  readonly log: { at: number; what: string; value: unknown }[] = [];

  private note(what: string, value: unknown): void {
    this.log.push({ at: Math.round(performance.now() / 1000), what, value });
    if (this.log.length > 60) this.log.shift();
  }

  onDead: (id: string) => void = () => {};

  constructor(parent: HTMLElement, before: Element | null, private channel: string) {
    this.layer = document.createElement('div');
    this.layer.className = 'tube';
    parent.insertBefore(this.layer, before);
    addEventListener('message', (e) => {
      if (!this.frame || e.source !== this.frame.contentWindow || typeof e.data !== 'string') return;
      this.heard = true;
      try {
        const data = JSON.parse(e.data) as { event?: string; info?: unknown };
        const info = data.info as { playerState?: unknown; currentTime?: unknown; muted?: unknown } | number | null | undefined;
        if (data.event === 'onError') { this.note('error', info); this.dead(); }
        if (info && typeof info === 'object') {
          if (info.muted === true && this.volume > 0) { this.send('setVolume', [this.volume]); this.send('unMute'); }
          if (typeof info.playerState === 'number' && info.playerState !== this.playerState) {
            this.playerState = info.playerState;
            this.note('state', info.playerState);
            if (info.playerState === 1 && !this.wanted) this.send('pauseVideo');
            if (info.playerState === 0) this.dead();
          }
          if (typeof info.currentTime === 'number') { if (info.currentTime !== this.time) this.reloads = 0; this.time = info.currentTime; }
        }
      } catch {}
    });
    setInterval(() => this.check(), 1500);
  }

  private check(): void {
    if (!this.frame || !this.wanted) return;
    if (!this.heard) this.listen();
    this.send('setVolume', [Math.max(0, this.volume)]);
    if (this.playerState !== 1 && this.playerState !== 3) this.send('playVideo');
    const now = performance.now();
    if (this.time !== this.lastTime) { this.lastTime = this.time; this.movedAt = now; this.nudged = false; return; }
    if (now - this.movedAt < STALL) return;
    if (!this.nudged) {
      this.nudged = true; this.movedAt = now;
      this.note('stalled', this.playerState);
      this.send('playVideo');
      return;
    }
    this.reloads++;
    this.note('reload', this.reloads);
    this.nudged = false;
    this.movedAt = now + Math.min(120_000, STALL * 2 ** Math.min(this.reloads, 5));
    this.playerState = -1;
    this.heard = false;
    this.frame.src = this.source();
  }

  private source(): string {
    return `https://www.youtube-nocookie.com/embed/${this.channel}?autoplay=1&mute=1&controls=0&disablekb=1&enablejsapi=1&fs=0&iv_load_policy=3&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
  }

  private dead(): void {
    if (this.wanted) this.onDead(this.channel);
  }

  tune(id: string): void {
    if (id === this.channel) return;
    this.channel = id;
    this.note('tune', id);
    if (!this.frame) return;
    if (!this.wanted) { this.unplug(); return; }
    this.forget();
    this.movedAt = performance.now();
    this.frame.src = this.source();
  }

  private forget(): void {
    this.playerState = -1; this.time = -1; this.lastTime = -1;
    this.heard = false; this.nudged = false; this.reloads = 0;
  }

  private unplug(): void {
    this.frame?.remove();
    this.frame = null;
    this.forget();
  }

  get playing(): boolean {
    return this.playerState === 1;
  }

  setOn(on: boolean): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (on && !this.frame) {
      const f = this.frame = document.createElement('iframe');
      f.width = String(W); f.height = String(H);
      f.allow = 'autoplay; encrypted-media';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.title = 'Gramophone';
      f.tabIndex = -1;
      f.src = this.source();
      f.addEventListener('load', () => this.listen());
      this.layer.appendChild(f);
    } else if (on) this.send('playVideo');
    else if (this.playing) this.send('pauseVideo');
    else this.unplug();
    this.layer.classList.toggle('on', on);
    if (on) { this.movedAt = performance.now(); this.nudged = false; }
  }

  setVolume(volume: number): void {
    const v = Math.round(Math.min(1, Math.max(0, volume)) * 100);
    if (v === this.volume) return;
    this.volume = v;
    this.send('setVolume', [v]);
  }

  private listen(): void {
    this.frame?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
  }

  private send(func: string, args: unknown[] = []): void {
    this.frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  }
}
