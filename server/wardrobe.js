const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

async function opens(env, request) {
  const key = env.WARDROBE_SECRET ?? '', [right, given] = await Promise.all([digest(`Bearer ${key}`), digest(request.headers.get('Authorization') ?? '')]);
  return key.length >= 16 && right.every((n, i) => n === given[i]);
}

async function open(db, { who }) {
  const { results } = await db.prepare('SELECT people.guest AS last, people.name, looks.guest, looks.worn FROM doors JOIN people ON people.id = doors.person LEFT JOIN looks ON looks.person = people.id WHERE doors.door = ?').bind(who).all();
  return { guest: results[0]?.last ?? '', name: results[0]?.name ?? '', looks: Object.fromEntries(results.filter((r) => r.guest !== null).map((r) => [r.guest, JSON.parse(r.worn)])) };
}

async function keep(db, { who, guest, looks, name }) {
  const person = crypto.randomUUID();
  await db.batch([
    db.prepare('INSERT INTO people (id, since) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM doors WHERE door = ?)').bind(person, Date.now(), who),
    db.prepare('INSERT INTO doors (door, person) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM doors WHERE door = ?)').bind(who, person, who),
    ...Object.entries(looks).map(([name, worn]) => db.prepare('INSERT INTO looks (person, guest, worn) SELECT person, ?, ? FROM doors WHERE door = ? ON CONFLICT (person, guest) DO UPDATE SET worn = excluded.worn').bind(name, JSON.stringify(worn), who)),
    ...(guest ? [db.prepare('UPDATE people SET guest = ? WHERE id = (SELECT person FROM doors WHERE door = ?)').bind(guest, who)] : []),
    ...(name === undefined ? [] : [db.prepare('UPDATE people SET name = ? WHERE id = (SELECT person FROM doors WHERE door = ?)').bind(name, who)]),
  ]);
  return {};
}

export default {
  async fetch(request, env) {
    if (!(await opens(env, request))) return new Response('Wrong key', { status: 401 });
    const work = { '/open': open, '/keep': keep }[new URL(request.url).pathname];
    if (!work || request.method !== 'POST') return new Response('Not found', { status: 404 });
    return Response.json(await work(env.WARDROBE, await request.json()));
  },
};
