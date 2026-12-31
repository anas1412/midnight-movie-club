const DB = 'midnight-movie-club.builds';
const STORE = 'built';

type Store = { db: IDBDatabase; keys: Set<string> } | null;
let opened: Promise<Store> | null = null, store: Store | undefined;

const PATIENCE = 400;
const soon = <T>(p: Promise<T>): Promise<T | undefined> => new Promise((done) => { const late = setTimeout(() => done(undefined), PATIENCE); void p.then((v) => { clearTimeout(late); done(v); }); });
let waited: Promise<unknown> | null = null;

function open(version: string): Promise<Store> {
  opened ??= new Promise((done) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        const db = req.result;
        try {
          const all = db.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys();
          all.onsuccess = () => { done({ db, keys: new Set(all.result.map(String)) }); forgetOthers(db, version); };
          all.onerror = () => done(null);
        } catch {
          done(null);
        }
      };
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
  void opened.then((s) => { store = s; });
  return opened;
}

function forgetOthers(db: IDBDatabase, version: string): void {
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    const req = store.openKeyCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (!String(cursor.key).startsWith(`${version}|`)) store.delete(cursor.key);
      cursor.continue();
    };
  } catch {}
}

export async function recall<T>(version: string, key: string): Promise<T | undefined> {
  await (waited ??= soon(open(version)));
  const full = `${version}|${key}`;
  const held = store;
  if (!held?.keys.has(full)) return undefined;
  return new Promise((done) => {
    try {
      const req = held.db.transaction(STORE, 'readonly').objectStore(STORE).get(full);
      req.onsuccess = () => done(req.result as T | undefined);
      req.onerror = () => done(undefined);
    } catch {
      done(undefined);
    }
  });
}

const writing = new Set<Promise<void>>();

export function keep(version: string, key: string, value: unknown): void {
  if (store) put(store.db, version, key, value);
  else if (store === undefined) {
    const copy = structuredClone(value), later: Promise<void> = open(version).then((s) => { if (s) put(s.db, version, key, copy); }).finally(() => writing.delete(later));
    writing.add(later);
  }
}

function put(db: IDBDatabase, version: string, key: string, value: unknown): void {
  const write = new Promise<void>((done) => {
    try {
      const tx = db.transaction(STORE, 'readwrite', { durability: 'relaxed' });
      tx.objectStore(STORE).put(value, `${version}|${key}`);
      tx.oncomplete = tx.onerror = tx.onabort = () => done();
    } catch {
      done();
    }
  });
  writing.add(write);
  void write.then(() => writing.delete(write));
}

export async function written(): Promise<void> {
  while (writing.size) await Promise.all(writing);
}
