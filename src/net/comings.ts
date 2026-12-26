/** Seconds someone may be gone before it is said: a line that drops and is back is nobody leaving. */
export const GONE = 2.5;

/** Who has come and who has left, in words, worked out from who is in the room. Nothing is said of those already there when you come in. */
export class Comings {
  private here: Map<number, string> | null = null;
  private going = new Map<number, { name: string; left: number }>();

  /** `room` is everyone else in it, by guest, with their names. Answers with the ones who have just come in. */
  roster(room: ReadonlyMap<number, string>): { i: number; name: string }[] {
    const was = this.here, came: { i: number; name: string }[] = [];
    this.here = new Map(room);
    if (!was) return came;
    for (const [i, name] of was) if (!room.has(i)) this.going.set(i, { name, left: GONE });
    for (const [i, name] of room) {
      if (was.has(i)) continue;
      // The same person back again, or changed into another guest.
      const back = [...this.going].find(([, g]) => g.name === name);
      if (back) this.going.delete(back[0]); else came.push({ i, name });
    }
    return came;
  }
  /** Time passes: the names of those who are not coming back. */
  tick(dt: number): string[] {
    const gone: string[] = [];
    for (const [i, g] of this.going) if ((g.left -= dt) <= 0) { this.going.delete(i); gone.push(g.name); }
    return gone;
  }
  /** Out of the room. */
  forget(): void { this.here = null; this.going.clear(); }
}
