import type { Fabric, Wear } from './tailoring/wear';

const BRASS = 0xd0a040, FLEECE: Fabric = { weave: 'knit', color: 0xe2d3b4 };

export const SPARE: readonly { name: string; shoes: string; wear: Wear }[] = [
  {
    name: 'Boating blazer', shoes: 'White lace-ups',
    wear: {
      shoes: { kind: 'laced', color: 0xd9cfb8, sock: 0xe6dcc6, sole: 0x7a3b22 }, trousers: { cloth: { weave: 'flannel', color: 0xe4d9c0 }, turnUps: true },
      shirt: { cloth: { weave: 'poplin', color: 0xece8de }, collar: 'turned', sleeves: 0, links: BRASS }, neck: { kind: 'bow', cloth: { weave: 'satin', color: 0x8c1420 } },
      jacket: { cloth: { weave: 'flannel', color: 0xe6dcc6, stripe: { color: 0x1846a8, gap: 0.03, width: 0.011 } }, facing: { weave: 'flannel', color: 0x1f3a5c }, lapels: 'notch', buttons: { count: 2, color: BRASS }, closes: 0.16, sleeves: 0.98, pockets: 'patch', flower: { weave: 'satin', color: 0xa81626 } },
    },
  },
  {
    name: 'Aviator', shoes: 'Flying boots',
    wear: {
      shoes: { kind: 'boot', color: 0x3a2012, sock: 0x4d4a42, shine: true }, gloves: { color: 0x462c1a, shine: true }, trousers: { cloth: { weave: 'worsted', color: 0x9a7f55 }, full: 0.02 },
      shirt: { cloth: { weave: 'poplin', color: 0xd8c9a4 }, collar: 'turned', sleeves: 0 }, scarf: { weave: 'satin', color: 0xe6e0d2 },
      jacket: { cloth: { weave: 'leather', color: 0x6b3c20 }, facing: FLEECE, cuffs: FLEECE, lapels: 'shawl', buttons: { count: 3, color: 0x2a1a12 }, closes: 0.42, sleeves: 0.98, belt: { hide: 0x2b170d, metal: { weave: 'gold', color: BRASS } } },
    },
  },
];
