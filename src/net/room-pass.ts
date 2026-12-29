const PATIENCE = 4000, KEEP = 3_600_000;

let held: { pass: string; at: number } | null = null;

export async function roomPass(): Promise<string | null> {
  if (held && Date.now() - held.at < KEEP) return held.pass;
  held = null;
  try {
    const answer = await fetch('/api/auth/me', { signal: AbortSignal.timeout(PATIENCE) });
    const { pass } = await answer.json() as { pass?: unknown };
    if (typeof pass === 'string' && /^[\w.-]+$/.test(pass)) held = { pass, at: Date.now() };
  } catch {}
  return held?.pass ?? null;
}

export const forgetPass = (): void => { held = null; };
