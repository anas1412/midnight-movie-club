export function contain(aspect: number, frame: number): { x: number; y: number } {
  return aspect >= frame ? { x: 1, y: frame / aspect } : { x: aspect / frame, y: 1 };
}

export const WISHES: DisplayMediaStreamOptions & { windowAudio: 'exclude' | 'window' | 'system'; systemAudio: 'include' | 'exclude' } = {
  video: { frameRate: { ideal: 60 } },
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, restrictOwnAudio: true } as MediaTrackConstraints,
  windowAudio: 'window',
  systemAudio: 'include',
};

export class ScreenShare {
  readonly video = document.createElement('video');
  private stream: MediaStream | null = null;
  own = false;
  setSound(volume: number, muted: boolean): void {
    this.loud = muted ? 0 : volume;
    this.video.volume = this.loud;
  }

  private loud = 1;
  onChange: (active: boolean) => void = () => {};

  constructor() {
    this.video.playsInline = true;
  }

  static get supported(): boolean {
    return typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  }

  get active(): boolean {
    return this.stream !== null;
  }

  get aspect(): number {
    return this.video.videoHeight ? this.video.videoWidth / this.video.videoHeight : 0;
  }

  async start(): Promise<'shared' | 'cancelled' | { failed: string }> {
    if (this.stream && this.own) return 'shared';
    if (!ScreenShare.supported) return { failed: 'this browser cannot share a screen' };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(WISHES);
    } catch (e) {
      const err = e as DOMException;
      console.warn('Screen share refused:', err.name, err.message);
      if (err.name === 'NotAllowedError' && /by user/i.test(err.message)) return 'cancelled';
      return { failed: `${err.name}: ${err.message}` };
    }
    this.show(stream, true);
    return 'shared';
  }

  watch(stream: MediaStream): void {
    if (this.stream) this.stop();
    this.show(stream, false);
  }

  get source(): MediaStream | null {
    return this.stream;
  }

  private show(stream: MediaStream, own: boolean): void {
    this.stream = stream; this.own = own;
    this.video.muted = own;
    this.video.volume = this.loud;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (this.stream === stream) this.stop(); });
    this.video.srcObject = stream;
    void this.video.play().catch(() => {});
    this.onChange(true);
  }

  resume(): void {
    if (this.stream && this.video.paused) void this.video.play().catch(() => {});
  }

  stop(): void {
    if (!this.stream) return;
    if (this.own) for (const track of this.stream.getTracks()) track.stop();
    this.stream = null;
    this.own = false;
    this.video.srcObject = null;
    this.onChange(false);
  }
}
