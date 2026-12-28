export interface VoiceSetting { volume: number; muted: boolean }

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  return Math.min(1, Math.max(0, (rms - 0.012) * 9));
}

export type Mic = 'on' | 'off' | 'blocked' | 'missing' | 'busy' | 'unarmed';

export function refusal(error: unknown): Mic {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'blocked';
}

interface Heard { audio: HTMLAudioElement; meter: AnalyserNode; source: MediaStreamAudioSourceNode }

export class Voice {
  readonly out = new MediaStream();
  micOn = false;
  onTrack: (track: MediaStreamTrack) => void = () => {};
  private ctx: AudioContext | null = null;
  private mic: MediaStreamTrack | null = null;
  private micMeter: AnalyserNode | null = null;
  private heard = new Map<number, Heard>();
  private buffer = new Float32Array(256);

  arm(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    this.ctx = new AudioContext();
    this.out.addTrack(this.ctx.createMediaStreamDestination().stream.getAudioTracks()[0]);
  }

  get armed(): boolean {
    return this.ctx !== null;
  }

  async toggleMic(): Promise<Mic> {
    if (!this.ctx) return 'unarmed';
    if (!this.mic) {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (error) {
        return refusal(error);
      }
      this.mic = stream.getAudioTracks()[0];
      for (const t of this.out.getTracks()) this.out.removeTrack(t);
      this.out.addTrack(this.mic);
      this.micMeter = new AnalyserNode(this.ctx, { fftSize: 256 });
      this.ctx.createMediaStreamSource(stream).connect(this.micMeter);
      this.onTrack(this.mic);
      this.micOn = true;
      return 'on';
    }
    this.micOn = !this.micOn;
    this.mic.enabled = this.micOn;
    return this.micOn ? 'on' : 'off';
  }

  attach(i: number, stream: MediaStream, setting: VoiceSetting): void {
    this.detach(i);
    if (!this.ctx) return;
    const audio = new Audio();
    audio.srcObject = stream;
    audio.autoplay = true;
    void audio.play().catch(() => {});
    const source = this.ctx.createMediaStreamSource(stream);
    const meter = new AnalyserNode(this.ctx, { fftSize: 256 });
    source.connect(meter);
    this.heard.set(i, { audio, meter, source });
    this.set(i, setting);
  }

  detach(i: number): void {
    const h = this.heard.get(i);
    if (!h) return;
    h.audio.pause(); h.audio.srcObject = null;
    h.source.disconnect();
    this.heard.delete(i);
  }

  move(from: number, to: number): void {
    const h = this.heard.get(from);
    if (!h) return;
    this.heard.delete(from); this.heard.set(to, h);
  }

  detachAll(): void {
    for (const i of [...this.heard.keys()]) this.detach(i);
  }

  set(i: number, setting: VoiceSetting): void {
    const h = this.heard.get(i);
    if (!h) return;
    h.audio.volume = Math.min(1, Math.max(0, setting.volume));
    h.audio.muted = setting.muted;
  }

  resume(): void {
    void this.ctx?.resume();
    for (const h of this.heard.values()) if (h.audio.paused) void h.audio.play().catch(() => {});
  }

  level(i: number): number {
    const h = this.heard.get(i);
    return h ? this.read(h.meter) : 0;
  }

  myLevel(): number {
    return this.micOn && this.micMeter ? this.read(this.micMeter) : 0;
  }

  private read(meter: AnalyserNode): number {
    meter.getFloatTimeDomainData(this.buffer);
    return loudness(this.buffer);
  }
}
