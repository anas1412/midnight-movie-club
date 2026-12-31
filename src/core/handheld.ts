export interface Device { agent: string; touches: number; fingerFirst: boolean }

export function handheld({ agent, touches, fingerFirst }: Device): boolean {
  if (/Windows|CrOS/.test(agent)) return false;
  if (/Android|iPhone|iPad|iPod|Mobile/.test(agent)) return true;
  return touches > 0 && (/Macintosh/.test(agent) || (/Linux/.test(agent) && fingerFirst));
}

export const thisDevice = (): Device => ({ agent: navigator.userAgent, touches: navigator.maxTouchPoints, fingerFirst: matchMedia('(pointer: coarse)').matches });
