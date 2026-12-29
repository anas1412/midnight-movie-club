const MANY = 1000;

export class Pace {
  constructor(most, span = 60000) {
    this.most = most;
    this.span = span;
    this.seen = new Map();
  }

  takes(who, now = Date.now()) {
    const past = this.seen.get(who);
    if (past && now - past.from < this.span) return ++past.times <= this.most;
    if (this.seen.size >= MANY) for (const [k, v] of this.seen) if (now - v.from >= this.span) this.seen.delete(k);
    this.seen.set(who, { from: now, times: 1 });
    return true;
  }
}

export function household(address) {
  if (!address.includes(':')) return address;
  const [left, right] = address.toLowerCase().split('::').map((half) => half.split(':').filter(Boolean));
  const groups = right ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
