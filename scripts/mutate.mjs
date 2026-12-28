import { execFileSync, fork } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseSync } from 'rolldown/experimental';

const SWAPS = { '<': '<=', '<=': '<', '>': '>=', '>=': '>', '===': '!==', '!==': '===', '+': '-', '-': '+', '*': '/', '/': '*', '&&': '||', '||': '&&' };
const TYPED = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSParameterProperty']);
const START = 180_000, SPARE = 15_000, SLOWER = 5, AT_ONCE = 3;

const args = process.argv.slice(2), option = (name, or) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? or);
const since = args.find((a) => a.startsWith('--since='))?.slice(8);
const SOURCE = /^(src|server|api)\/.*(?<!\.d)\.(ts|js|mjs)$/, SEEN = /^src\/(main\.ts$|ui\/|render\/|world\/|characters\/)/;
const changed = new Map();
if (since) {
  let name = '';
  for (const l of execFileSync('git', ['diff', '-U0', '--no-color', '--no-renames', since, '--', 'src', 'server', 'api'], { encoding: 'utf8', maxBuffer: 1e9 }).split('\n')) {
    if (l.startsWith('+++ ')) name = l.slice(6).trim();
    const m = /^@@ \S+ \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (!m || !SOURCE.test(name) || !existsSync(name)) continue;
    const lines = changed.get(name) ?? new Set();
    for (let i = 0; i < Number(m[2] ?? 1); i++) lines.add(Number(m[1]) + i);
    changed.set(name, lines);
  }
  for (const f of changed.keys()) if (SEEN.test(f)) { console.log(`${f}: is looked at in the playtest, not measured here`); changed.delete(f); }
  if (!changed.size) { console.log('No logic has changed'); process.exit(0); }
}
const from = option('from', 0), to = option('to', Infinity);
const files = since ? [...changed.keys()] : args.filter((a) => !a.startsWith('--')), most = option('most', 30), floor = option('floor', 0);
if (!files.length || files.some((f) => !existsSync(f))) { console.error('npm run mutate -- <source file>... [--most=30] [--floor=80] [--from=<line>] [--to=<line>]\nnpm run mutate -- --since=<commit> [--most=30] [--floor=80]'); process.exit(2); }

function mutantsOf(file) {
  const code = readFileSync(file, 'utf8'), out = [], textual = (n) => n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string');
  const add = (n, text) => out.push({ file: resolve(file).replaceAll('\\', '/'), name: file, start: n.start, end: n.end, text, line: code.slice(0, n.start).split('\n').length, was: code.slice(n.start, n.end) });
  const between = (n) => { const at = code.indexOf(n.operator, n.left.end); return { start: at, end: at + n.operator.length }; };
  const walk = (n) => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (!n || typeof n.type !== 'string' || (n.type.startsWith('TS') && !TYPED.has(n.type)) || n.type === 'ImportDeclaration') return;
    if ((n.type === 'BinaryExpression' || n.type === 'LogicalExpression') && SWAPS[n.operator] && !textual(n.left) && !textual(n.right)) add(between(n), SWAPS[n.operator]);
    if (n.type === 'UnaryExpression' && n.operator === '!') add(n, code.slice(n.argument.start, n.argument.end));
    if (n.type === 'Literal' && typeof n.value === 'boolean') add(n, String(!n.value));
    if ((n.type === 'IfStatement' || n.type === 'ConditionalExpression') && n.test.type !== 'BinaryExpression' && n.test.type !== 'UnaryExpression') add(n.test, `!(${code.slice(n.test.start, n.test.end)})`);
    if (n.type === 'ExpressionStatement' && ['CallExpression', 'AssignmentExpression'].includes(n.expression.type)) add(n.expression, 'void 0');
    for (const [k, v] of Object.entries(n)) if (v && typeof v === 'object' && k !== 'typeAnnotation' && k !== 'returnType' && k !== 'typeArguments') walk(v);
  };
  walk(parseSync(file, code).program);
  return out;
}

function sample(list, n) {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
}

const withHelpers = (test) => { const code = readFileSync(test, 'utf8'); return [code, ...[...code.matchAll(/from '\.\/([\w-]+)'/g)].map(([, name]) => `tests/${name}.ts`).filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8'))].join('\n'); };
const naming = (file) => {
  const path = `../${file.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\.ts$/, '')}'`;
  return readdirSync('tests').filter((t) => t.endsWith('.test.ts')).map((t) => `tests/${t}`).filter((t) => withHelpers(t).includes(path));
};

function worker(file) {
  const child = fork('scripts/mutate-worker.mjs', [resolve(file).replaceAll('\\', '/'), ...naming(file)], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const answer = (limit) => new Promise((done) => {
    const settle = (m) => { clearTimeout(late); child.off('message', settle); child.off('exit', gone); done(m); };
    const gone = () => settle(null), late = setTimeout(() => { child.kill(); settle(null); }, limit);
    child.on('message', settle); child.on('exit', gone);
  });
  return { ready: answer(START), stop: () => child.kill(), ask: (mutant, limit) => { if (child.connected) child.send({ mutant }); return answer(limit); } };
}

let failed = false;
for (const file of files) {
  const all = mutantsOf(file).filter((m) => (!since || changed.get(file).has(m.line)) && m.line >= from && m.line <= to), chosen = sample(all, most), queue = [...chosen], missed = [];
  let endless = 0;
  if (!all.length) { console.log(`${file}: nothing in it to break`); continue; }
  const first = worker(file), state = await first.ready;
  if (!state?.clean) { console.error(`${file}: its tests fail before anything is changed`); process.exit(1); }
  if (!state.tests) { first.stop(); console.log(`${file}: no test loads it`); failed ||= floor > 0; continue; }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, chosen.length) }, async (_, i) => {
    let w = i ? worker(file) : first;
    await w.ready;
    for (let m = queue.shift(); m; m = queue.shift()) {
      const said = await w.ask(m, SPARE + state.took * SLOWER);
      if (said?.wrong) throw new Error(said.wrong);
      if (process.env.MUTATE_LOG) console.log(m.line, said ? (said.passed ? 'missed' : 'caught') : 'never ended');
      if (said?.passed) missed.push(m);
      if (!said) { endless++; w = worker(file); await w.ready; }
    }
    w.stop();
  }));
  const share = chosen.length ? Math.round((1 - missed.length / chosen.length) * 100) : 100;
  console.log(`${file}: ${share}% caught (${chosen.length - missed.length} of ${chosen.length} tried, ${all.length} possible${endless ? `, ${endless} never ended` : ''})`);
  for (const m of missed.sort((a, b) => a.start - b.start)) console.log(`  line ${m.line}: ${m.was.replace(/\s+/g, ' ').slice(0, 90)}  ->  ${m.text.replace(/\s+/g, ' ').slice(0, 60)}`);
  failed ||= share < floor && missed.length > 1;
}
process.exit(failed ? 1 : 0);
