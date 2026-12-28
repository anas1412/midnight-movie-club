import type { Player } from './player';

export interface Want { at: number; running: boolean; rate: number; live: boolean; mark: number }

const NEAR = 0.2, SETTLED = 0.05, FAR = 1.5;
const AGAIN = 3000, STUCK = 4000, LOADING = 1500, LOST = 10000;
const COLD = 9000;

export class Follower {
  private mark = -1;
  up = false;
  private askedAt = 0;
  private cold = true;
  private tries = 0;
  private jumpedAt = 0;
  private jumped = false;
  private lead = 0;
  private loadingSince = 0;
  private stalled = false;
  private nudging = false;
  private rate = 1;
  private stillAt = -1;

  constructor(private player: Player, private cue: (mark: number, ok: boolean) => void) {}

  tick(now: number, want: Want): void {
    const { player } = this;
    if (want.mark !== this.mark) {
      if (this.mark >= 0) this.jump(want);
      this.mark = want.mark;
      this.up = this.stalled = this.jumped = false; this.loadingSince = 0; this.tries = 0; this.stillAt = -1;
      this.askedAt = now;
      player.hush(true);
      player.play();
    }
    if (!this.up) { this.raise(now, want); return; }
    if (player.state === 'ended') return;

    if (player.state === 'loading') {
      if (!this.loadingSince) this.loadingSince = now;
      if (!this.stalled && want.running && now - this.loadingSince > LOADING) { this.stalled = true; this.cue(this.mark, false); }
      if (now - this.loadingSince > LOST) { this.loadingSince = now; this.jump(want); player.play(); }
      if (this.stalled || want.running) return;
    } else {
      this.loadingSince = 0;
      if (this.stalled) { this.stalled = false; this.cue(this.mark, true); }
    }

    if (!want.running) {
      if (player.state === 'playing') player.pause();
      else if (!want.live && this.stillAt !== want.at && Math.abs(want.at - player.position()) > 0.5) { this.stillAt = want.at; player.seek(want.at); }
      return;
    }
    if (player.state !== 'playing') { player.play(); return; }
    if (want.live) { this.speed(want.rate); return; }

    const off = want.at - player.position();
    if (this.jumped && now - this.jumpedAt > 1000) { this.jumped = false; this.lead = Math.min(2, Math.max(0, this.lead + off)); }
    if (Math.abs(off) > FAR && player.skips) {
      if (now - this.jumpedAt < AGAIN) return;
      this.jumpedAt = now; this.jumped = true; this.nudging = false;
      this.speed(want.rate);
      player.seek(want.at + this.lead);
      return;
    }
    if (Math.abs(off) > NEAR) this.nudging = true; else if (Math.abs(off) < SETTLED) this.nudging = false;
    const by = !this.nudging ? 0 : Math.abs(off) > 0.6 ? 0.1 : 0.05;
    this.speed(want.rate * (1 + Math.sign(off) * by));
  }

  private raise(now: number, want: Want): void {
    const { player } = this;
    if (player.state === 'playing' && (want.live || Math.abs(player.position() - want.at) < FAR * 4)) {
      this.up = true; this.cold = false;
      this.jumpedAt = now;
      if (!want.running) player.pause();
      player.hush(false);
      this.rate = 0;
      this.speed(want.rate);
      this.cue(this.mark, true);
      return;
    }
    if (now - this.askedAt < (this.cold ? COLD : STUCK)) return;
    this.askedAt = now;
    if (++this.tries % 3 === 0) { this.cold = true; player.reload(want.at); } else { this.jump(want); player.play(); }
  }

  private jump(want: Want): void {
    if (!want.live) this.player.seek(want.at);
  }

  private speed(rate: number): void {
    const r = Math.round(rate * 100) / 100;
    if (r === this.rate) return;
    this.rate = r;
    this.player.setRate(r);
  }
}
