import type { RemoteTrack, Room } from 'livekit-client';

/**
 * Where the shared screen and the voices travel: a LiveKit room, which takes one copy of each from
 * whoever sends it and passes it on to everyone else. Browser to browser, the host had to send the
 * screen once for every guest, and each voice went out once for every listener.
 *
 * It is known here only by names the server made up (`id`); who is which guest is the session's to say.
 */
export interface StudioLike {
  /** This browser's name in there, or '' while it is not in. */
  readonly id: string;
  /** Goes into the studio called `room`. Resolves to whether it got in; never rejects. */
  enter(room: string): Promise<boolean>;
  leave(): void;
  /** The voice, or the shared screen, that `id` is sending, if any. The same stream each time it is asked for. */
  voice(id: string): MediaStream | null;
  film(id: string): MediaStream | null;
  /** What this browser sends, from now on or as soon as it is in; null for nothing. */
  sendVoice(track: MediaStreamTrack | null): void;
  sendFilm(stream: MediaStream | null): void;
  /** Something arrived or went. */
  onChange: () => void;
  /** The studio let this browser go and it could not get back: the free allowance is spent, or the network blocks it. */
  onGone: () => void;
}

/** How long getting in may take before the direct links are used instead. */
const LIMIT = 8000;
/** The film: full HD, for motion rather than small print. What it costs a viewer is 1.8 GB an hour. */
const FILM = { maxBitrate: 4_000_000, maxFramerate: 30 };
/** A smaller copy, for a viewer whose line cannot carry the full one. */
const SMALL = { width: 960, height: 540, maxBitrate: 900_000, maxFramerate: 30 };

type Sent = { film: MediaStreamTrack[]; voice: MediaStreamTrack | null };

export class Studio implements StudioLike {
  id = '';
  onChange: () => void = () => {};
  onGone: () => void = () => {};
  private room: Room | null = null;
  private voices = new Map<string, MediaStream>();
  private films = new Map<string, MediaStream>();
  private wantVoice: MediaStreamTrack | null = null;
  private wantFilm: MediaStream | null = null;
  private sent: Sent = { film: [], voice: null };
  /** Goes up with every way in or out, so a late answer to an earlier one is dropped. */
  private epoch = 0;
  /** Sending is one step after another: a share stopped and started again must not cross itself. */
  private queue: Promise<void> = Promise.resolve();

  async enter(name: string): Promise<boolean> {
    this.leave();
    const epoch = this.epoch;
    let room: Room | null = null;
    try {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMIT);
      const answer = await fetch('/api/studio', { method: 'POST', body: JSON.stringify({ room: name }), headers: { 'Content-Type': 'application/json' }, signal: stop.signal }).finally(() => clearTimeout(timer));
      if (!answer.ok || epoch !== this.epoch) return false;
      const pass = await answer.json() as { url?: unknown; token?: unknown; id?: unknown };
      if (typeof pass.url !== 'string' || !/^wss?:\/\//.test(pass.url) || typeof pass.token !== 'string' || typeof pass.id !== 'string') return false;
      const { Room, RoomEvent, Track } = await import('livekit-client');
      if (epoch !== this.epoch) return false;
      // The tracks sent are the game's own: it stops them, never the studio.
      const made = room = new Room({ stopLocalTrackOnUnpublish: false });
      const place = (source: string): Map<string, MediaStream> => (source === Track.Source.Microphone ? this.voices : this.films);
      made.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _, who) => {
        if (this.room !== made) return;
        const held = place(track.source), stream = held.get(who.identity) ?? new MediaStream();
        stream.addTrack(track.mediaStreamTrack);
        held.set(who.identity, stream);
        this.onChange();
      });
      made.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _, who) => {
        if (this.room !== made) return;
        const held = place(track.source), stream = held.get(who.identity);
        stream?.removeTrack(track.mediaStreamTrack);
        if (stream && !stream.getTracks().length) held.delete(who.identity);
        this.onChange();
      });
      made.on(RoomEvent.Disconnected, () => {
        if (this.room !== made) return;
        this.forget();
        this.onGone();
      });
      let late = 0;
      const slow = new Promise<never>((_, no) => { late = window.setTimeout(() => no(new Error('no answer')), LIMIT); });
      // Set first: what the others are sending can arrive while the way in is still finishing.
      this.room = made;
      await Promise.race([made.connect(pass.url, pass.token), slow]).finally(() => clearTimeout(late));
      if (epoch !== this.epoch) { void made.disconnect(false); return false; }
      this.id = pass.id;
      this.send();
      return true;
    } catch (e) {
      console.warn('LiveKit is not available, so players link directly:', e instanceof Error ? e.message : e);
      if (epoch === this.epoch) this.forget();
      void room?.disconnect(false);
      return false;
    }
  }

  leave(): void {
    const room = this.room;
    this.forget();
    this.wantFilm = null;
    void room?.disconnect(false);
  }

  private forget(): void {
    this.epoch++;
    this.room = null; this.id = '';
    this.voices.clear(); this.films.clear();
    this.sent = { film: [], voice: null };
  }

  voice(id: string): MediaStream | null { return this.voices.get(id) ?? null; }

  /** Only once its picture is here: the sound can arrive first. */
  film(id: string): MediaStream | null {
    const s = this.films.get(id);
    return s?.getVideoTracks().length ? s : null;
  }

  sendVoice(track: MediaStreamTrack | null): void { this.wantVoice = track; this.send(); }
  sendFilm(stream: MediaStream | null): void { this.wantFilm = stream; this.send(); }

  /** Brings what is being sent into line with what is wanted. */
  private send(): void {
    this.queue = this.queue.then(() => this.sync()).catch((e: unknown) => { console.warn('Could not send to the studio:', e); });
  }

  private async sync(): Promise<void> {
    const { room, sent } = this;
    if (!room || !this.id) return;
    const { AudioPresets, Track, VideoPreset } = await import('livekit-client');
    const me = room.localParticipant, film = this.wantFilm?.getTracks().filter((t) => t.readyState === 'live') ?? [];
    for (const t of sent.film.filter((x) => !film.includes(x))) {
      sent.film = sent.film.filter((x) => x !== t);
      await me.unpublishTrack(t, false);
    }
    if (sent.voice && sent.voice !== this.wantVoice) { const was = sent.voice; sent.voice = null; await me.unpublishTrack(was, false); }
    for (const t of film) {
      if (sent.film.includes(t) || this.room !== room) continue;
      sent.film.push(t);
      if (t.kind === 'video') {
        // A film is motion: keep it smooth, and let the picture soften if the line is short.
        t.contentHint = 'motion';
        await me.publishTrack(t, {
          source: Track.Source.ScreenShare, screenShareEncoding: FILM, degradationPreference: 'maintain-framerate',
          simulcast: true, screenShareSimulcastLayers: [new VideoPreset(SMALL.width, SMALL.height, SMALL.maxBitrate, SMALL.maxFramerate)],
        });
      } else await me.publishTrack(t, { source: Track.Source.ScreenShareAudio, audioPreset: AudioPresets.musicHighQualityStereo, forceStereo: true, dtx: false, red: false });
    }
    if (this.wantVoice && sent.voice !== this.wantVoice && this.room === room) {
      sent.voice = this.wantVoice;
      await me.publishTrack(this.wantVoice, { source: Track.Source.Microphone, audioPreset: AudioPresets.music, dtx: true, red: true });
    }
  }
}
