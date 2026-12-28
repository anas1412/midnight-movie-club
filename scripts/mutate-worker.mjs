import { readFileSync } from 'node:fs';
import { createVitest } from 'vitest/node';

const [, , file, ...tests] = process.argv;
let mutant = null;
const plugin = {
  name: 'mutant',
  enforce: 'pre',
  load(id) {
    if (!mutant || id.split('?')[0].replaceAll('\\', '/') !== file) return;
    const code = readFileSync(file, 'utf8');
    return code.slice(0, mutant.start) + mutant.text + code.slice(mutant.end);
  },
};
const vitest = await createVitest('test', { config: false, watch: false, related: [file], include: tests.length ? tests : ['tests/**/*.test.ts'], environment: 'node', pool: 'threads', maxWorkers: 2, fsModuleCache: false, reporters: [{}] }, { plugins: [plugin] });
const specs = await vitest.getRelevantTestSpecifications();

let whole = 0;
const passes = async (next) => {
  mutant = next;
  vitest.invalidateFile(file);
  const { testModules, unhandledErrors } = await vitest.runTestSpecifications(specs);
  if (unhandledErrors.length > 0 || testModules.some((m) => !m.ok())) return false;
  const ran = testModules.flatMap((m) => [...m.children.allTests()]).filter((t) => t.result().state === 'passed').length;
  if (!next) whole = ran;
  else if (ran !== whole) throw new Error(`Only ${ran} of the ${whole} tests of ${file} ran`);
  return true;
};

process.on('message', async ({ mutant: next }) => {
  try { process.send({ passed: await passes(next) }); } catch (e) { process.send({ wrong: e.message }); }
});
const began = Date.now(), clean = specs.length === 0 || (await passes(null));
process.send({ ready: true, tests: specs.length, clean, took: Date.now() - began });
