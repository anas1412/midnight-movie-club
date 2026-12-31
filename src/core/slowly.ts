export function atOnce<T>(work: Generator<void, T>): T {
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}

const SLICE = 8;

export async function slowly<T>(work: Generator<void, T>, rest: () => Promise<void>, now = (): number => performance.now()): Promise<T> {
  for (;;) {
    for (const from = now(); now() - from < SLICE;) { const step = work.next(); if (step.done) return step.value; }
    await rest();
  }
}
