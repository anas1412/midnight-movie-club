// @ts-expect-error
import { DatabaseSync } from 'node:sqlite';

export class DurableObject {
  constructor(public ctx: unknown, public env: unknown) {}
}

export class FakeStorage {
  alarm: number | null = null;
  private db = new DatabaseSync(':memory:');
  sql = {
    exec: (query: string, ...args: (string | number)[]) => {
      if (!args.length && query.includes(';')) { this.db.exec(query); return { toArray: () => [], rowsWritten: 0 }; }
      const said = this.db.prepare(query);
      if (/^\s*SELECT/i.test(query)) { const rows = said.all(...args); return { toArray: () => rows, rowsWritten: 0 }; }
      return { toArray: () => [], rowsWritten: Number(said.run(...args).changes) };
    },
  };
  kept = new Map<string, string>();
  get = async (name: string): Promise<unknown> => { const v = this.kept.get(name); return v === undefined ? undefined : JSON.parse(v); };
  put = async (all: Record<string, unknown>): Promise<void> => { for (const [name, v] of Object.entries(all)) this.kept.set(name, JSON.stringify(v)); };
  delete = async (name: string): Promise<boolean> => this.kept.delete(name);
  deleteAll = async (): Promise<void> => { this.kept.clear(); };
  deleteAlarm = async (): Promise<void> => { this.alarm = null; };
  getAlarm = async (): Promise<number | null> => this.alarm;
  setAlarm = async (at: number): Promise<void> => { this.alarm = at; };
}

export class FakeD1 {
  broken = false;
  db = new DatabaseSync(':memory:');
  constructor(tables: string) { this.db.exec(tables); }
  prepare(query: string): { bind(...args: (string | number)[]): { run(): void; all(): Promise<{ results: unknown[] }> } } {
    return { bind: (...args) => ({ run: () => { if (this.broken) throw new Error('D1_ERROR'); this.db.prepare(query).run(...args); }, all: async () => { if (this.broken) throw new Error('D1_ERROR'); return { results: this.db.prepare(query).all(...args) }; } }) };
  }
  async batch(work: { run(): void }[]): Promise<void> {
    if (this.broken) throw new Error('D1_ERROR');
    this.db.exec('BEGIN');
    try { for (const w of work) w.run(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
}

export class FakeBucket {
  held = new Map<string, Uint8Array>();
  async put(name: string, body: ReadableStream): Promise<void> { this.held.set(name, new Uint8Array(await new Response(body).arrayBuffer())); }
  async get(name: string): Promise<{ body: Uint8Array; size: number } | null> { const b = this.held.get(name); return b ? { body: b, size: b.length } : null; }
  async delete(names: string[]): Promise<void> {
    if (names.length > 1000) throw new Error('R2 takes 1000 names at most');
    for (const n of names) this.held.delete(n);
  }
}

export const only = <T>(object: T): { idFromName(name: string): string; get(id: string): T } => ({ idFromName: (n) => n, get: () => object });

export class FakeSocket {
  static readonly OPEN = 1;
  readyState = 1;
  sent: { type: string; src?: string; dst?: string; payload?: unknown }[] = [];
  closed: [number, string] | null = null;
  broken = false;
  echoed = 0;
  private note = '';
  accept(): void {}
  send(text: string): void { if (this.broken) throw new Error('gone'); this.sent.push(JSON.parse(text)); }
  close(code: number, why: string): void { this.readyState = 3; this.closed ??= [code, why]; }
  serializeAttachment(v: unknown): void { this.note = JSON.stringify(v); }
  deserializeAttachment(): { id: string; token: string; seen: number } | null { return this.note ? JSON.parse(this.note) : null; }
}

export class FakeSockets {
  storage = new FakeStorage();
  all: { ws: FakeSocket; tags: string[] }[] = [];
  answersAlone: unknown[] = [];
  setWebSocketAutoResponse(pair: unknown): void { this.answersAlone.push(pair); }
  acceptWebSocket(ws: FakeSocket, tags: string[]): void { this.all.push({ ws, tags }); }
  getWebSockets(tag?: string): FakeSocket[] { return this.all.filter((s) => s.ws.readyState === 1 && (tag === undefined || s.tags.includes(tag))).map((s) => s.ws); }
  getWebSocketAutoResponseTimestamp(ws: FakeSocket): Date | null { return ws.echoed ? new Date(ws.echoed) : null; }
}
