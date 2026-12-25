/** How a picture of `aspect` fits inside a frame of `frame` (both width over height) without cropping. */
export function contain(aspect: number, frame: number): { x: number; y: number } {
  return aspect >= frame ? { x: 1, y: frame / aspect } : { x: aspect / frame, y: 1 };
}

/**
 * What the browser is asked for. All of it is wished for, none of it demanded: a browser that does not know a wish
 * passes over it, and one that is made to keep it may refuse to share at all.
 */
export const WISHES: DisplayMediaStreamOptions & { windowAudio: 'exclude' | 'window' | 'system'; systemAudio: 'include' | 'exclude' } = {
  // As large as it is, and up to 60 pictures a second. Unasked, browsers capture 30.
  video: { frameRate: { ideal: 60 } },
  // The film's own sound, both sides of it, without the clean-up meant for a voice at a microphone. A whole screen
  // comes with everything the computer plays: the house itself is left out of that, or everyone in the room
  // would hear their own voice come back.
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, restrictOwnAudio: true } as MediaTrackConstraints,
  // A window comes with its own sound alone, not with the computer's.
  windowAudio: 'window',
  systemAudio: 'include',
};

/**
 * Shows a tab, window or display the player picks on the big screen. The browser's own
 * picker chooses what is shared. This is the host's half only: sending the picture to
 * other guests belongs to the network layer.
 */
export class ScreenShare {
  readonly video = document.createElement('video');
  private stream: MediaStream | null = null;
  /** True while the picture is this browser's own capture, false for one received from the room. */
  own = false;
  /** Loudness of a screen received from the room; one's own capture is always silent here. */
  setSound(volume: number, muted: boolean): void {
    this.loud = muted ? 0 : volume;
    this.video.volume = this.loud;
  }

  private loud = 1;
  /** Called when sharing starts or stops, however it was stopped. */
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

  /** Width over height of the shared picture, or 0 until its first frame arrives. */
  get aspect(): number {
    return this.video.videoHeight ? this.video.videoWidth / this.video.videoHeight : 0;
  }

  /**
   * Must be called from a key or click handler. Resolves 'shared'; 'cancelled' if the player closed
   * the picker; or why the browser would not share, in its own words, to be told to the player.
   */
  async start(): Promise<'shared' | 'cancelled' | { failed: string }> {
    // Already showing our own capture. Someone else's picture does not stop us: ours takes its place.
    if (this.stream && this.own) return 'shared';
    if (!ScreenShare.supported) return { failed: 'this browser cannot share a screen' };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(WISHES);
    } catch (e) {
      const err = e as DOMException;
      console.warn('Screen share refused:', err.name, err.message);
      // Closing the picker is "denied by user"; the browser or the system refusing says otherwise.
      if (err.name === 'NotAllowedError' && /by user/i.test(err.message)) return 'cancelled';
      return { failed: `${err.name}: ${err.message}` };
    }
    this.show(stream, true);
    return 'shared';
  }

  /** Shows a screen someone else in the room is sharing, with its sound. */
  watch(stream: MediaStream): void {
    if (this.stream) this.stop();
    this.show(stream, false);
  }

  get source(): MediaStream | null {
    return this.stream;
  }

  private show(stream: MediaStream, own: boolean): void {
    this.stream = stream; this.own = own;
    // The sharer already hears the tab itself; everyone else needs the sound.
    this.video.muted = own;
    this.video.volume = this.loud;
    // The browser's own "Stop sharing" button ends the track without telling anyone else.
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (this.stream === stream) this.stop(); });
    this.video.srcObject = stream;
    void this.video.play().catch(() => {});
    this.onChange(true);
  }

  /** Browsers refuse sound until the page is clicked; call this from a click. */
  resume(): void {
    if (this.stream && this.video.paused) void this.video.play().catch(() => {});
  }

  stop(): void {
    if (!this.stream) return;
    // Only our own capture is ours to end; a received screen is just let go.
    if (this.own) for (const track of this.stream.getTracks()) track.stop();
    this.stream = null;
    // Whoever's it was, nothing is being shown now. Left set, this made the share key think a
    // share was still running and do nothing.
    this.own = false;
    this.video.srcObject = null;
    this.onChange(false);
  }
}
