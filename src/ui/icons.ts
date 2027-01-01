import armchair from 'lucide-static/icons/armchair.svg?raw';
import mouse from 'lucide-static/icons/mouse.svg?raw';
import share from 'lucide-static/icons/screen-share.svg?raw';
import sound from 'lucide-static/icons/volume-2.svg?raw';
import chat from 'lucide-static/icons/message-circle.svg?raw';
import mic from 'lucide-static/icons/mic.svg?raw';
import menu from 'lucide-static/icons/menu.svg?raw';
import copy from 'lucide-static/icons/copy.svg?raw';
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
import wave from 'lucide-static/icons/hand.svg?raw';
import laugh from 'lucide-static/icons/laugh.svg?raw';
import dance from 'lucide-static/icons/footprints.svg?raw';
import glass from 'lucide-static/icons/martini.svg?raw';
import cup from 'lucide-static/icons/coffee.svg?raw';
import food from 'lucide-static/icons/popcorn.svg?raw';
import give from 'lucide-static/icons/hand-helping.svg?raw';
import book from 'lucide-static/icons/book-open.svg?raw';
import drop from 'lucide-static/icons/arrow-down-to-line.svg?raw';
import charleston from 'lucide-static/icons/zap.svg?raw';
import shimmy from 'lucide-static/icons/audio-waveform.svg?raw';
import truckin from 'lucide-static/icons/pointer.svg?raw';
import snakehips from 'lucide-static/icons/worm.svg?raw';
import emotes from 'lucide-static/icons/smile.svg?raw';
import image from 'lucide-static/icons/image-plus.svg?raw';
import door from 'lucide-static/icons/door-closed.svg?raw';
import letter from 'lucide-static/icons/message-square-text.svg?raw';
import renew from 'lucide-static/icons/refresh-cw.svg?raw';
import coins from 'lucide-static/icons/coins.svg?raw';
import remove from 'lucide-static/icons/x.svg?raw';

const remote = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7.5" r="1.5"/><path d="M10.5 13h.01M13.5 13h.01M10.5 17h.01M13.5 17h.01"/></svg>';

const applaud = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.6 14.8 10.9 8.500a1.700 1.700 0 0 1 2.400 2.400l1.900-1.900a1.700 1.700 0 0 1 2.400 2.400l1-1a1.700 1.700 0 0 1 2.400 2.400l-5.700 6.300a6.200 6.200 0 0 1-8.900.2l-1.800-1.900a1.900 1.900 0 0 1 0-2.600z"/><path d="M3 11.200 8.300 5.900a1.700 1.700 0 0 1 2.400 0"/><path d="M14 2v2M18.500 3.500 17.200 5M21.500 7l-1.800.6"/></svg>';

const point = truckin.replace('<svg', '<svg style="transform: rotate(90deg)"');

const ICONS = { armchair, mouse, share, sound, chat, mic, menu, copy, crown, watch, full, link, film, play, pause, back, ahead, captions, speed, picture, list, repeat, remove, remote, emotes, dance, glass, cup, food, give, book, drop, charleston, shimmy, truckin, snakehips, wave, applaud, laugh, point, image, letter, door, coins, renew };
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'icon';
  el.innerHTML = ICONS[name].replace(/<!--[\s\S]*?-->/, '');
  el.setAttribute('aria-hidden', 'true');
  return el;
}
