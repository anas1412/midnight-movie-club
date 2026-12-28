export const GONE = 2.5;

export class Comings {
  private here: Map<number, string> | null = null;
  private going = new Map<number, { name: string; left: number }>();

  roster(room: ReadonlyMap<number, string>): { i: number; name: string }[] {
    const was = this.here, came: { i: number; name: string }[] = [];
    this.here = new Map(room);
    if (!was) return came;
    for (const [i, name] of was) if (!room.has(i)) this.going.set(i, { name, left: GONE });
    for (const [i, name] of room) {
      if (was.has(i)) continue;
      const back = [...this.going].find(([, g]) => g.name === name);
      if (back) this.going.delete(back[0]); else came.push({ i, name });
    }
    return came;
  }
  tick(dt: number): string[] {
    const gone: string[] = [];
    for (const [i, g] of this.going) if ((g.left -= dt) <= 0) { this.going.delete(i); gone.push(g.name); }
    return gone;
  }
  forget(): void { this.here = null; this.going.clear(); }
}
