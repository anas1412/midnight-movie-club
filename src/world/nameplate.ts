import type { Door } from '../net/account';

export interface PlateText {
  name: string;
  caret: number;
  sign: 'asking' | 'silent' | 'none' | 'offered' | 'signed';
  writing: boolean;
  doors: Door[];
  lit: Partial<Record<Door | 'leave' | 'rename' | 'hint', number>>;
  pressed: Door | 'leave' | 'rename' | null;
}

export const BLANK_PLATE: PlateText = { name: '', caret: -1, sign: 'asking', writing: false, doors: [], lit: {}, pressed: null };

const MARKS: Record<Door, { title: string; path: string; size: number }> = {
  google: { title: 'GOOGLE', size: 50, path: 'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z' },
  discord: { title: 'DISCORD', size: 58, path: 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z' },
};

const WIDE = 768, TALL = 640, SHARP = 2, MIDDLE = WIDE / 2;
const GOLD = [226, 189, 98], LAMP = [255, 240, 200], EDGE = '#d9b25a', DARK = '#05100b';
const LINE = 540, DOORS_APART = 224, DOOR_Y = 436, RING = 60, WORDS_APART = 256;

const inked = (lit: number): string => `rgb(${GOLD.map((c, i) => Math.round(c + (LAMP[i] - c) * lit)).join()})`;

export function paintNamePlate(c: HTMLCanvasElement, { name, caret, sign, writing, doors, lit, pressed }: PlateText): void {
  if (c.width !== WIDE * SHARP) { c.width = WIDE * SHARP; c.height = TALL * SHARP; }
  const g = c.getContext('2d') as CanvasRenderingContext2D & { letterSpacing: string };
  g.setTransform(SHARP, 0, 0, SHARP, 0, 0);

  const gilded = (draw: () => void, light = 0, sunk = 0): void => {
    g.save();
    g.translate(2 - sunk, 3 - sunk);
    g.fillStyle = g.strokeStyle = DARK;
    draw();
    g.restore();
    g.save();
    g.translate(sunk / 2, sunk / 2);
    g.fillStyle = g.strokeStyle = inked(light);
    if (light > 0) { g.shadowColor = `rgba(255,190,90,${light * 0.9})`; g.shadowBlur = 26 * light * SHARP; }
    draw();
    g.restore();
  };
  const letters = (text: string, x: number, y: number, font: string, spacing: number, light = 0, sunk = 0): void => {
    g.font = font; g.letterSpacing = `${spacing}px`;
    gilded(() => g.fillText(text, x + spacing / 2, y), light, sunk);
  };
  const rule = (x0: number, x1: number, y: number, width: number): void => {
    g.strokeStyle = EDGE; g.lineWidth = width;
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
  };

  const enamel = g.createLinearGradient(0, 0, 0, TALL);
  enamel.addColorStop(0, '#173a2c'); enamel.addColorStop(1, '#0c2219');
  g.fillStyle = '#b8923f'; g.fillRect(0, 0, WIDE, TALL);
  g.fillStyle = enamel; g.fillRect(14, 14, 740, 612);
  g.strokeStyle = EDGE; g.lineWidth = 4; g.strokeRect(34, 34, 700, 572);
  g.lineWidth = 1.5; g.strokeRect(46, 46, 676, 548);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  letters('MIDNIGHT', MIDDLE, 150, '700 94px Georgia, serif', 8);
  letters('MOVIE CLUB', MIDDLE, 238, '700 74px Georgia, serif', 6);
  rule(200, 568, 272, 2);
  g.fillStyle = EDGE; g.beginPath(); g.moveTo(384, 264); g.lineTo(392, 272); g.lineTo(384, 280); g.lineTo(376, 272); g.fill();
  if (sign === 'asking' || sign === 'silent') {
    const [first, second] = sign === 'asking' ? ['One moment, please.', 'We are looking for your name.'] : ['The house does not answer yet.', 'It tries again by itself.'];
    letters(first, MIDDLE, 410, 'italic 400 44px Georgia, serif', 1, lit.hint ?? 0);
    letters(second, MIDDLE, 474, 'italic 400 38px Georgia, serif', 1, lit.hint ?? 0);
    return;
  }
  letters({ none: 'Type your name here', offered: 'Sign in to step inside', signed: writing ? 'What shall we call you?' : 'Good evening' }[sign], MIDDLE, 326, 'italic 400 38px Georgia, serif', 1, lit.hint ?? 0);

  if (sign === 'offered') {
    doors.forEach((door, i) => {
      const { title, path, size } = MARKS[door], x = MIDDLE + (i - (doors.length - 1) / 2) * DOORS_APART;
      const light = lit[door] ?? 0, sunk = pressed === door ? 2 : 0, mark = new Path2D(path);
      gilded(() => {
        g.lineWidth = 4; g.beginPath(); g.arc(x, DOOR_Y, RING, 0, 7); g.stroke();
        g.lineWidth = 1.5; g.beginPath(); g.arc(x, DOOR_Y, RING - 8, 0, 7); g.stroke();
        g.translate(x - size / 2, DOOR_Y - size / 2); g.scale(size / 24, size / 24);
        g.fill(mark);
      }, light, sunk);
      letters(title, x, LINE, '700 28px Georgia, serif', 4, light, sunk);
      if (i) letters('or', x - DOORS_APART / 2, DOOR_Y + 12, 'italic 400 38px Georgia, serif', 1);
    });
    return;
  }

  const LINE_WIDE = 540, NAME_LINE = 436, BASE = 414, BIG = 76;
  rule(MIDDLE - LINE_WIDE / 2, MIDDLE + LINE_WIDE / 2, NAME_LINE, 2.5);
  const font = (size: number): string => `700 ${size}px Georgia, serif`;
  g.letterSpacing = '2px'; g.font = font(BIG);
  letters(name, MIDDLE, BASE, font(Math.min(BIG, (BIG * (LINE_WIDE - 20)) / Math.max(1, g.measureText(name).width))), 2);
  if (caret >= 0) {
    const all = g.measureText(name).width, before = g.measureText([...name].slice(0, caret).join('')).width;
    g.fillStyle = inked(0); g.fillRect(MIDDLE - all / 2 + before, BASE - 54, 4, 64);
  }
  if (sign === 'signed' && !writing) {
    for (const [what, text, side] of [['rename', 'Change name', -1], ['leave', 'Sign out', 1]] as const) {
      const x = MIDDLE + side * WORDS_APART / 2, light = lit[what] ?? 0, sunk = pressed === what ? 2 : 0;
      letters(text, x, LINE, 'italic 400 36px Georgia, serif', 1, light, sunk);
      const half = g.measureText(text).width / 2;
      gilded(() => g.fillRect(x - half, LINE + 9, half * 2, 1.5), light, sunk);
    }
  }
}
