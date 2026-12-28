export type Layout = 'qwerty' | 'azerty' | 'qwertz';

const OVERRIDES: Record<Layout, Record<string, string>> = {
  qwerty: {},
  azerty: { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M' },
  qwertz: { KeyY: 'Z', KeyZ: 'Y' },
};

const NAMED: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Space: 'Space', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter',
  ShiftLeft: 'Shift', ShiftRight: 'Shift', AltLeft: 'Alt', AltRight: 'Alt', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
};

export function labelFor(code: string, layout: Layout): string {
  const override = OVERRIDES[layout][code];
  if (override) return override;
  if (NAMED[code]) return NAMED[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

export function layoutFromMap(get: (code: string) => string | undefined): Layout | null {
  const q = get('KeyQ')?.toLowerCase();
  const w = get('KeyW')?.toLowerCase();
  const y = get('KeyY')?.toLowerCase();
  if (q === 'a' || w === 'z') return 'azerty';
  if (y === 'z') return 'qwertz';
  if (q === 'q' && w === 'w') return 'qwerty';
  return null;
}

export function inferLayout(code: string, key: string): Layout | null {
  const k = key.toLowerCase();
  if (k.length !== 1) return null;
  const azerty: Record<string, string> = { KeyQ: 'a', KeyW: 'z', KeyA: 'q', KeyZ: 'w' };
  if (azerty[code] === k) return 'azerty';
  if ((code === 'KeyY' && k === 'z') || (code === 'KeyZ' && k === 'y')) return 'qwertz';
  if (code in azerty && code.slice(3).toLowerCase() === k) return 'qwerty';
  return null;
}

export async function detectLayout(): Promise<Layout | null> {
  try {
    const kb = (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    if (!kb?.getLayoutMap) return null;
    const map = await kb.getLayoutMap();
    return layoutFromMap((code) => map.get(code));
  } catch {
    return null;
  }
}
