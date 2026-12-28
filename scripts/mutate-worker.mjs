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
const vitest = await createVitest('test', { config: false, watch: false, related: [file], include: tests.length ? tests : ['tests/**/*.test.ts'], environment: 'node', pool: 'threads', maxWorkers: 2, bail: 1, fsModuleCache: false, reporters: [{}] }, { plugins: [plugin] });
const specs = await vitest.getRelevantTestSpecifications();

const passes = async (next) => {
  mutant = next;
  vitest.invalidateFile(file);
  const { testModules, unhandledErrors } = await vitest.runTestSpecifications(specs);
  return unhandledErrors.length === 0 && testModules.every((m) => m.ok());
};

process.on('message', async ({ mutant: next }) => process.send({ passed: await passes(next) }));
const began = Date.now(), clean = specs.length === 0 || (await passes(null));
process.send({ ready: true, tests: specs.length, clean, took: Date.now() - began });
