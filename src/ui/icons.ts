import armchair from 'lucide-static/icons/armchair.svg?raw';
import mouse from 'lucide-static/icons/mouse.svg?raw';
import share from 'lucide-static/icons/screen-share.svg?raw';
import sound from 'lucide-static/icons/volume-2.svg?raw';
import chat from 'lucide-static/icons/message-circle.svg?raw';
import mic from 'lucide-static/icons/mic.svg?raw';
import menu from 'lucide-static/icons/menu.svg?raw';
import copy from 'lucide-static/icons/copy.svg?raw';
import leave from 'lucide-static/icons/log-out.svg?raw';
import crown from 'lucide-static/icons/crown.svg?raw';
import watch from 'lucide-static/icons/eye.svg?raw';
import full from 'lucide-static/icons/maximize.svg?raw';

/** Lucide icons (ISC), inlined so their strokes take the text colour. */
const ICONS = { armchair, mouse, share, sound, chat, mic, menu, copy, leave, crown, watch, full };
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'icon';
  // The licence comment each file opens with stays in the bundle's sources, not in every icon drawn.
  el.innerHTML = ICONS[name].replace(/<!--[\s\S]*?-->/, '');
  el.setAttribute('aria-hidden', 'true');
  return el;
}
