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
import link from 'lucide-static/icons/link.svg?raw';
import film from 'lucide-static/icons/film.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import back from 'lucide-static/icons/rotate-ccw.svg?raw';
import ahead from 'lucide-static/icons/rotate-cw.svg?raw';
import captions from 'lucide-static/icons/captions.svg?raw';
import speed from 'lucide-static/icons/gauge.svg?raw';
import picture from 'lucide-static/icons/monitor.svg?raw';
import list from 'lucide-static/icons/list-video.svg?raw';
import repeat from 'lucide-static/icons/repeat.svg?raw';
import remove from 'lucide-static/icons/x.svg?raw';

/** A remote control: Lucide has none, so this one is drawn to match them. */
const remote = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7.5" r="1.5"/><path d="M10.5 13h.01M13.5 13h.01M10.5 17h.01M13.5 17h.01"/></svg>';

/** Lucide icons (ISC), inlined so their strokes take the text colour. */
const ICONS = { armchair, mouse, share, sound, chat, mic, menu, copy, leave, crown, watch, full, link, film, play, pause, back, ahead, captions, speed, picture, list, repeat, remove, remote };
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'icon';
  // The licence comment each file opens with stays in the bundle's sources, not in every icon drawn.
  el.innerHTML = ICONS[name].replace(/<!--[\s\S]*?-->/, '');
  el.setAttribute('aria-hidden', 'true');
  return el;
}
