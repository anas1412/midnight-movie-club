import { Vector3, type Camera } from 'three';
import type { Action, Bindings } from '../core/bindings';
import { isFullscreen } from '../core/fullscreen';
import { labelFor, type Layout } from '../core/keyboard-layout';
import { PianoKeys } from './keys';
import { icon, type IconName } from './icons';
import type { MenuActions } from './menu';
import { Arrival, type ArrivalActions } from './arrival';
import { People, slider } from './people';
import { Wheel, type Choice } from './wheel';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
};
const projected = new Vector3();
const CLOSE = 'Close the room';

interface Item { root: HTMLElement; label: HTMLElement }

export class Hud {
  private root: HTMLElement;
  private bar: HTMLElement;
  private side: HTMLElement;
  private stand: Item;
  private mic: Item;
  private share: Item;
  private chat: Item;
  private full: Item;
  private mouse: Item;
  private menuItem: Item;
  private hints: HTMLElement;
  private toast: HTMLElement;
  private toastTimer = 0;
  private prompt: HTMLElement;
  private promptText: HTMLElement;
  private purse: HTMLElement;
  private purseCount: HTMLElement;
  private purseGain: HTMLElement;
  private readout: HTMLElement;
  private volume: HTMLInputElement;
  private house: HTMLInputElement;
  private roomRow: HTMLElement;
  private feedback: HTMLElement;
  private code: HTMLElement;
  private lockRow: HTMLElement;
  private lockLabel: HTMLElement;
  private openRow: HTMLButtonElement;
  private openLabel: HTMLElement;
  private isOpen = false;
  private closeRow: HTMLButtonElement;
  private closeText: HTMLElement;
  private sure = 0;
  readonly people: People;
  arrival!: Arrival;
  private dress: HTMLElement;
  private dressName: HTMLElement;
  private dressTurn: HTMLElement[];
  private dressMore: HTMLElement;
  private dressRows = new Map<Action, HTMLElement>();
  private use: Item;
  private drop: Item;
  private give: Item;
  private offer: HTMLElement;
  private offerText: HTMLElement;
  private offerNo: HTMLElement;
  private dressNote: HTMLElement;
  private dressLabel: HTMLElement;
  private dressConfirm: HTMLElement;
  private dressBack: HTMLElement;
  private dressLeave: HTMLElement;
  private keyEls: { node: HTMLElement; action: Action }[] = [];
  private layout: Layout = 'qwerty';

  onCarryOn: (() => void) | null = null;
  onPress: ((action: Action) => void) | null = null;

  readonly corner: HTMLElement;

  get element(): HTMLElement {
    return this.root;
  }

  constructor(parent: HTMLElement, private bindings: Bindings, actions: MenuActions, onSound: (volume: number, muted: boolean) => void, onHouse: (volume: number) => void, onVoice: (i: number, volume: number, muted: boolean) => void) {
    this.root = el('div', 'hud', parent);
    this.corner = el('div', 'corner-talk', this.root);

    const shade = el('div', 'menu-shade', this.root);
    shade.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.menu')) this.onCarryOn?.(); });
    const menu = el('div', 'menu', shade);
    this.roomRow = el('div', 'row', menu);
    this.code = el('span', 'menu-code', this.roomRow);
    const invite = el('button', 'press lit', this.roomRow);
    invite.type = 'button';
    invite.append(icon('copy'), 'Copy invite');
    invite.addEventListener('click', () => { invite.blur(); actions.copyLink(); });
    const film = el('label', 'row', menu);
    el('span', 'volume-of', film).textContent = 'Screen volume';
    this.volume = slider('Volume of the big screen and the television', (v) => onSound(v, false));
    film.append(this.volume);
    const house = el('label', 'row', menu);
    el('span', 'volume-of', house).textContent = 'House sounds';
    this.house = slider('Volume of the house: the clock, the front door, applause and laughter', onHouse);
    house.append(this.house);
    this.people = new People(menu, onVoice, (i) => actions.giveHost(i), (i) => actions.giveRemote(i));
    const keys = el('div', 'menu-keys', menu);
    this.lockRow = this.menuRow(keys, 'Who can share', 'lock');
    this.lockLabel = el('span', 'menu-value');
    this.lockRow.insertBefore(this.lockLabel, this.lockRow.lastChild);
    this.openRow = el('button', 'row press', keys);
    this.openRow.type = 'button';
    el('span', 'row-what', this.openRow).textContent = 'Who can come in';
    this.openLabel = el('span', 'menu-value', this.openRow);
    this.openRow.addEventListener('click', () => { this.openRow.blur(); actions.setPublic(!this.isOpen); });
    this.closeRow = el('button', 'row press', keys);
    this.closeRow.type = 'button';
    this.closeRow.append(icon('door'));
    this.closeText = el('span', '', this.closeRow);
    this.closeText.textContent = CLOSE;
    this.closeRow.addEventListener('click', () => {
      this.closeRow.blur();
      if (this.sure) { this.unsure(); actions.quit(); return; }
      this.closeText.textContent = 'Everyone goes home. Press again to close';
      this.sure = window.setTimeout(() => this.unsure(), 5000);
    });
    this.menuRow(keys, 'Jump', 'jump', false);
    const feedback = this.feedback = el('button', 'row press off', keys);
    feedback.type = 'button';
    feedback.append(icon('letter'), 'Send feedback');
    feedback.addEventListener('click', () => { feedback.blur(); actions.feedback(); });
    const leave = el('button', 'row press', keys);
    leave.type = 'button';
    leave.append(icon('leave'), 'Leave the house');
    leave.addEventListener('click', () => { leave.blur(); actions.leave(); });

    this.bar = el('div', 'bar', this.root);
    this.hints = el('div', 'hints', this.bar);
    const move = el('div', 'item', this.hints);
    for (const a of ['forward', 'left', 'back', 'right'] as const) this.keycap(a, move);
    move.append('Move');
    const look = el('div', 'item', this.hints);
    look.append(icon('mouse'), 'Look around');

    const hands = el('div', 'hands', this.bar);
    this.use = this.item('glass', 'Sip', 'use', hands);
    this.drop = this.item('drop', 'Put it down', 'drop', hands);
    this.give = this.item('give', 'Give', 'give', hands);
    this.setHolding(null);
    this.side = el('div', 'side', this.root);
    this.stand = this.item('armchair', 'Stand up', 'interact');
    this.stand.root.classList.add('stand');
    this.mic = this.item('mic', 'Mic off', 'mic');
    this.share = this.item('share', 'Share', 'share');
    this.item('watch', 'Watch', 'view');
    this.chat = this.item('chat', 'Chat', 'chat');
    this.item('emotes', 'Emotes', 'emotes');
    this.full = this.item('full', 'Full screen', 'fullscreen');
    document.addEventListener('fullscreenchange', () => { this.full.label.textContent = isFullscreen() ? 'Exit full screen' : 'Full screen'; });
    this.mouse = this.item('mouse', 'Free mouse', 'mouse');
    this.mouse.root.classList.add('mouse');
    this.menuItem = this.item('menu', 'Menu', 'pause');

    this.prompt = el('div', 'prompt', this.root);
    this.keycap('interact', this.prompt);
    this.promptText = el('span', '', this.prompt);
    this.offer = el('div', 'box offer', this.root);
    this.offerText = el('span', '', this.offer);
    this.keycap('give', this.offer);
    this.offerNo = el('div', 'row', this.offer);
    this.offerNo.append('No, thank you');
    this.keycap('drop', this.offerNo);
    this.dress = el('div', 'box dress', this.root);
    this.dressLabel = el('div', 'dress-label', this.dress);
    const turn = el('div', 'row', this.dress);
    this.dressTurn = [this.keycap('left', turn)];
    this.dressName = el('span', 'dress-name', turn);
    this.dressTurn.push(this.keycap('right', turn));
    this.dressNote = el('div', 'dress-note', this.dress);
    const confirm = el('div', 'row', this.dress);
    this.dressConfirm = el('span', '', confirm);
    this.keycap('interact', confirm);
    this.dressMore = el('div', 'dress-more', this.dress);
    this.dressBack = el('div', 'row', this.dress);
    this.dressLeave = el('span', '', this.dressBack);
    this.keycap('back', this.dressBack);

    this.purse = el('div', 'purse off', this.root);
    const held = el('div', 'item', this.purse);
    this.purseGain = el('span', 'purse-gain', held);
    held.append(icon('coins'));
    this.purseCount = el('span', 'purse-count', held);
    el('div', 'purse-how', this.purse).textContent = 'A coin a minute in a public room';
    this.readout = el('pre', 'readout', this.root);
    this.toast = el('div', 'toast', this.root);
    this.toast.setAttribute('role', 'status');
    this.setLayout('qwerty');
    this.setSeated(false);
    this.setOnline(false);
    this.setHost(false, false, false);
  }

  mountArrival(name: string, actions: ArrivalActions): void {
    this.arrival = new Arrival(this.root, (action, on) => this.keycap(action, on), name, actions);
    this.setLayout(this.layout);
  }

  mountWheel<T extends string>(choices: readonly Choice<T>[], onPick: (id: T) => void, onTap?: () => void): Wheel<T> {
    const wheel = new Wheel(this.root, choices, (action, on) => this.keycap(action, on), onPick, onTap);
    this.setLayout(this.layout);
    return wheel;
  }

  private keycap(action: Action, parent: HTMLElement): HTMLElement {
    const node = el('kbd', 'key', parent);
    this.keyEls.push({ node, action });
    return node;
  }

  private pressing(b: HTMLButtonElement, action: Action): void {
    b.type = 'button';
    b.addEventListener('click', () => { b.blur(); this.onPress?.(action); });
  }

  private item(name: IconName, text: string, action: Action, into = this.side): Item {
    const root = el('button', 'item press', into);
    this.pressing(root, action);
    root.append(icon(name));
    const label = el('span', '', root);
    label.textContent = text;
    this.keycap(action, root);
    return { root, label };
  }

  private menuRow(parent: HTMLElement, text: string, action: Action, press = true): HTMLElement {
    const row = el(press ? 'button' : 'div', press ? 'row press' : 'row', parent);
    if (row instanceof HTMLButtonElement) this.pressing(row, action);
    el('span', 'row-what', row).textContent = text;
    this.keycap(action, row);
    return row;
  }

  setSeated(seated: boolean): void {
    this.stand.root.classList.toggle('off', !seated);
  }

  setHolding(use: string | null, picture: IconName = 'glass', drop = '', give = ''): void {
    if (picture !== this.held) { this.held = picture; this.use.root.querySelector('.icon')!.replaceWith(icon(picture)); }
    for (const [item, text] of [[this.use, use], [this.drop, use && drop], [this.give, use && give]] as const) {
      item.root.classList.toggle('off', !text);
      if (text && item.label.textContent !== text) item.label.textContent = text;
    }
  }

  private held: IconName = 'glass';
  private piano: PianoKeys | null = null;
  mountPiano(on: ConstructorParameters<typeof PianoKeys>[1]): PianoKeys {
    this.piano = new PianoKeys(this.root, on);
    this.setLayout(this.layout);
    return this.piano;
  }
  setPlaying(on: boolean): void {
    this.root.classList.toggle('playing', on);
    this.piano?.show(on);
  }

  setTaught(taught: boolean): void {
    this.root.classList.toggle('taught', taught);
  }

  setCoins(coins: number | null, gained: number): void {
    this.purse.classList.toggle('off', coins === null);
    if (coins === null) return;
    this.purseCount.textContent = coins.toLocaleString('en');
    this.purseCount.setAttribute('aria-label', coins === 1 ? '1 coin' : `${coins} coins`);
    if (gained <= 0) return;
    this.purseGain.textContent = `+${gained}`;
    this.purseGain.getAnimations().forEach((a) => a.cancel());
    this.purseGain.animate([{ opacity: 0, transform: 'translateY(.5em)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 3500);
  }

  offerFeedback(): void {
    this.feedback.classList.remove('off');
  }

  setSharing(on: boolean): void {
    this.root.classList.toggle('sharing', on);
  }

  setRunning(on: boolean): void {
    this.root.classList.toggle('running', on);
  }

  setShow(running: boolean, sharing: boolean, reel: boolean): void {
    this.share.root.classList.toggle('lit', running);
    const label = sharing ? 'Stop sharing' : reel ? 'On screen' : running ? 'Stop the screen' : 'Share';
    if (this.share.label.textContent !== label) this.share.label.textContent = label;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    for (const k of this.keyEls) k.node.textContent = labelFor(this.bindings.primary(k.action), layout);
    this.piano?.label(layout);
  }

  get currentLayout(): Layout {
    return this.layout;
  }

  setState(state: 'title' | 'room' | 'paused' | 'theatre'): void {
    this.root.dataset.state = state;
    this.menuItem.root.classList.toggle('lit', state === 'paused');
    this.menuItem.label.textContent = state === 'paused' ? 'Close' : 'Menu';
  }

  setWatching(watching: boolean): void {
    this.root.classList.toggle('watching', watching);
  }

  setPrompt(text: string | null, at: Vector3 | null, camera: Camera): void {
    if (!text || !at) { this.prompt.classList.remove('on'); return; }
    projected.copy(at).project(camera);
    if (projected.z > 1) { this.prompt.classList.remove('on'); return; }
    this.promptText.textContent = text;
    const x = Math.min(0.8, Math.max(0.2, (projected.x + 1) / 2)), y = Math.min(0.8, Math.max(0.18, (1 - projected.y) / 2));
    this.prompt.style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px) translate(-50%, -100%)`;
    this.prompt.classList.add('on');
  }

  setOffer(text: string | null, at: Vector3 | null, camera: Camera, no = true): void {
    const shown = text !== null && at !== null && projected.copy(at).project(camera).z <= 1;
    this.offer.classList.toggle('on', shown);
    if (!shown) return;
    if (this.offerText.textContent !== text) this.offerText.textContent = text;
    this.offerNo.classList.toggle('off', !no);
    const x = Math.min(0.78, Math.max(0.22, (projected.x + 1) / 2)), y = Math.min(0.75, Math.max(0.2, (1 - projected.y) / 2));
    this.offer.style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px) translate(-50%, 0)`;
  }

  setUsing(on: boolean): void {
    this.root.classList.toggle('using', on);
  }

  setChooser(c: { label?: string; name: string; note?: string; confirm: string; leave?: string; wide?: boolean; plain?: boolean; more?: { action: Action; text: string }[] } | null): void {
    this.root.classList.toggle('dressing', c !== null);
    if (!c) return;
    this.dress.classList.toggle('wide', c.wide === true);
    this.dressLabel.textContent = c.label ?? '';
    this.dressName.textContent = c.name;
    this.dressNote.textContent = c.note ?? '';
    this.dressConfirm.textContent = c.confirm;
    this.dressConfirm.parentElement!.classList.toggle('off', !c.confirm);
    for (const k of this.dressTurn) k.classList.toggle('off', c.plain === true);
    for (const row of this.dressRows.values()) row.classList.add('off');
    for (const { action, text } of c.more ?? []) {
      let row = this.dressRows.get(action);
      if (!row) {
        this.dressRows.set(action, (row = el('div', 'row', this.dressMore)));
        el('span', '', row); this.keycap(action, row); this.setLayout(this.layout);
      }
      row.classList.remove('off');
      row.firstElementChild!.textContent = text;
    }
    this.dressLeave.textContent = c.leave ?? '';
    this.dressBack.classList.toggle('off', !c.leave);
  }

  private rails: { row: HTMLElement; value: HTMLElement }[] = [];
  private wardrobe: HTMLElement | null = null;
  private wardrobeNote!: HTMLElement;
  setWardrobe(rows: { label: string; value: string }[] | null, at = 0, note = ''): void {
    this.root.classList.toggle('wardrobing', rows !== null);
    if (!rows) return;
    if (!this.wardrobe) {
      const box = this.wardrobe = el('div', 'box wardrobe', this.root);
      for (const _ of rows) {
        const row = el('div', 'rail', box);
        el('span', 'rail-label', row);
        this.keycap('left', row);
        const value = el('span', 'rail-value', row);
        this.keycap('right', row);
        this.rails.push({ row, value });
      }
      this.wardrobeNote = el('div', 'rail-note', box);
      const foot = el('div', 'rail-foot', box);
      for (const [text, ...keys] of [['Move', 'forward', 'back'], ['Wear this', 'interact'], ['As you were', 'drop']] as [string, ...Action[]][]) {
        const one = el('span', 'rail-key', foot);
        for (const k of keys) this.keycap(k, one);
        one.append(text);
      }
      this.setLayout(this.layout);
    }
    rows.forEach(({ label, value }, i) => {
      const r = this.rails[i];
      r.row.firstElementChild!.textContent = label; r.value.textContent = value;
      r.row.classList.toggle('on', i === at);
    });
    this.wardrobeNote.textContent = note;
  }

  setMouse(free: boolean): void {
    this.mouse.label.textContent = free ? 'Look around' : 'Free mouse';
    this.mouse.root.classList.toggle('lit', free);
  }

  setMic(on: boolean): void {
    this.mic.label.textContent = on ? 'Mic on' : 'Mic off';
    this.mic.root.classList.toggle('lit', on);
  }

  private unsure(): void {
    clearTimeout(this.sure);
    this.sure = 0;
    this.closeText.textContent = CLOSE;
  }

  setHost(host: boolean, locked: boolean, open: boolean): void {
    this.closeRow.classList.toggle('off', !host);
    this.root.classList.toggle('hosting', host);
    (this.lockRow as HTMLButtonElement).disabled = !host;
    this.openRow.disabled = !host; this.isOpen = open;
    this.openLabel.textContent = open ? 'Anyone' : 'By invite';
    this.lockLabel.textContent = locked ? 'Only the host' : 'Everyone';
  }

  setSound(volume: number, muted: boolean): void {
    this.volume.value = String(muted ? 0 : Math.round(volume * 100));
    this.volume.style.setProperty('--at', `${this.volume.value}%`);
  }

  setHouse(volume: number): void {
    this.house.value = String(Math.round(volume * 100));
    this.house.style.setProperty('--at', `${this.house.value}%`);
  }

  setRoom(code: string | null): void {
    this.roomRow.classList.toggle('off', code === null);
    if (code !== null && this.code.textContent !== code) this.code.textContent = code;
  }

  say(text: string, stay = false): void {
    clearTimeout(this.toastTimer);
    if (text) this.toast.textContent = text;
    this.toast.classList.toggle('on', text !== '');
    if (text && !stay) this.toastTimer = window.setTimeout(() => this.toast.classList.remove('on'), 5000);
  }

  setOnline(online: boolean): void {
    if (!online) this.setRoom(null);
    for (const e of [this.chat.root, this.mic.root, this.lockRow, this.openRow]) e.classList.toggle('off', !online);
    this.root.classList.toggle('online', online);
  }

  setReadout(text: string | null): void {
    this.readout.textContent = text ?? '';
    this.readout.classList.toggle('on', text !== null);
  }
}
