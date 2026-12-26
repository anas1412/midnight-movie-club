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

/** One thing to press: its picture, what it does and its key. */
interface Item { root: HTMLElement; label: HTMLElement }

/**
 * Everything drawn over the game, all of it in one hand (hud.css): plain words, a pale keycap, and
 * lamp yellow for whatever is on. Nothing stands on screen that is not needed at that moment:
 *   bottom centre  the first steps, and what can be done with what is in hand
 *   bottom right   the few things pressed all evening, and the way to the menu, in a small column
 *   bottom left    the chat
 *   top centre     what just happened: short notices that fade
 *   the left       the menu, on Escape: the room's code, everyone's volume, and the other keys
 * A prompt for the thing in front of you (a seat, the mirror) floats over that thing.
 * Key labels follow the player's keyboard layout.
 */
export class Hud {
  private root: HTMLElement;
  /** Bottom centre, and down the right. */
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
  private readout: HTMLElement;
  private volume: HTMLInputElement;
  private house: HTMLInputElement;
  private roomRow: HTMLElement;
  private code: HTMLElement;
  private lockRow: HTMLElement;
  private lockLabel: HTMLElement;
  readonly people: People;
  /** Outside, before the door: who you come as, and your name. */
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

  /** Called when the room beside the menu is clicked: carry on. */
  onCarryOn: (() => void) | null = null;
  /** Called when something is clicked that a key also does, as if that key had been pressed. */
  onPress: ((action: Action) => void) | null = null;

  /** Bottom left, where the chat mounts. */
  readonly corner: HTMLElement;

  /** Where things placed over the world (names over heads) mount. */
  get element(): HTMLElement {
    return this.root;
  }

  constructor(parent: HTMLElement, private bindings: Bindings, actions: MenuActions, onSound: (volume: number, muted: boolean) => void, onHouse: (volume: number) => void, onVoice: (i: number, volume: number, muted: boolean) => void) {
    this.root = el('div', 'hud', parent);
    this.corner = el('div', 'corner-talk', this.root);

    // The menu: down the left side, over a shade that leaves the rest of the room in view.
    const shade = el('div', 'menu-shade', this.root);
    shade.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.menu')) this.onCarryOn?.(); });
    const menu = el('div', 'menu', shade);
    this.roomRow = el('div', 'row', menu);
    this.code = el('span', 'menu-code', this.roomRow);
    const invite = el('button', 'press lit', this.roomRow);
    invite.type = 'button';
    invite.append(icon('copy'), 'Copy invite');
    invite.addEventListener('click', () => { invite.blur(); actions.copyLink(); });
    // Sound is each person's own: set here, kept for next time.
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
    // This one is for the room, not the menu: here only to say which key it is.
    this.menuRow(keys, 'Jump', 'jump', false);
    const leave = el('button', 'row press', keys);
    leave.type = 'button';
    leave.append(icon('leave'), 'Leave the room');
    leave.addEventListener('click', () => { leave.blur(); actions.leave(); });

    // First steps: how to move and look. Shown until the player has moved and looked, then never again.
    this.bar = el('div', 'bar', this.root);
    this.hints = el('div', 'hints', this.bar);
    const move = el('div', 'item', this.hints);
    for (const a of ['forward', 'left', 'back', 'right'] as const) this.keycap(a, move);
    move.append('Move');
    const look = el('div', 'item', this.hints);
    look.append(icon('mouse'), 'Look around');

    // What can be done with what is in hand.
    const hands = el('div', 'hands', this.bar);
    this.use = this.item('glass', 'Sip', 'use', hands);
    this.drop = this.item('drop', 'Put it down', 'drop', hands);
    this.give = this.item('give', 'Give', 'give', hands);
    this.setHolding(null);
    // The keys pressed all evening, one under the other.
    this.side = el('div', 'side', this.root);
    this.stand = this.item('armchair', 'Stand up', 'interact');
    this.stand.root.classList.add('stand');
    this.mic = this.item('mic', 'Mic off', 'mic');
    this.share = this.item('share', 'Share', 'share');
    this.item('watch', 'Watch', 'view');
    this.chat = this.item('chat', 'Chat', 'chat');
    this.item('emotes', 'Emotes', 'emotes');
    this.full = this.item('full', 'Full screen', 'fullscreen');
    // It may be left by the browser's own key too.
    document.addEventListener('fullscreenchange', () => { this.full.label.textContent = isFullscreen() ? 'Exit full screen' : 'Full screen'; });
    this.mouse = this.item('mouse', 'Free mouse', 'mouse');
    this.mouse.root.classList.add('mouse');
    this.menuItem = this.item('menu', 'Menu', 'pause');

    this.prompt = el('div', 'prompt', this.root);
    this.keycap('interact', this.prompt);
    this.promptText = el('span', '', this.prompt);
    // Something held out to you: a key to take it with, and one to say no.
    this.offer = el('div', 'box offer', this.root);
    this.offerText = el('span', '', this.offer);
    this.keycap('give', this.offer);
    this.offerNo = el('div', 'row', this.offer);
    this.offerNo.append('No, thank you');
    this.keycap('drop', this.offerNo);
    // A chooser at the bottom: at the mirror, who you would be; at the television, its channel.
    // Left and right turn through the choices; the keys below say what confirming and leaving do.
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

    this.readout = el('pre', 'readout', this.root);
    this.toast = el('div', 'toast', this.root);
    this.toast.setAttribute('role', 'status');
    this.setLayout('qwerty');
    this.setSeated(false);
    this.setOnline(false);
    this.setHost(false, false);
  }

  /** Puts the arrival's name, guest and way in on the street, with the name last used already on it. */
  mountArrival(name: string, actions: ArrivalActions): void {
    this.arrival = new Arrival(this.root, (action, on) => this.keycap(action, on), name, actions);
    this.setLayout(this.layout);
  }

  /** A wheel to choose from, over everything in the room. */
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

  /** A button that does what its key does. It never keeps the focus: the keys are the game's. */
  private pressing(b: HTMLButtonElement, action: Action): void {
    b.type = 'button';
    b.addEventListener('click', () => { b.blur(); this.onPress?.(action); });
  }

  /** One thing to press, in the column unless said otherwise. */
  private item(name: IconName, text: string, action: Action, into = this.side): Item {
    const root = el('button', 'item press', into);
    this.pressing(root, action);
    root.append(icon(name));
    const label = el('span', '', root);
    label.textContent = text;
    this.keycap(action, root);
    return { root, label };
  }

  /** One line of the menu's keys: what it does, and its key. */
  private menuRow(parent: HTMLElement, text: string, action: Action, press = true): HTMLElement {
    const row = el(press ? 'button' : 'div', press ? 'row press' : 'row', parent);
    if (row instanceof HTMLButtonElement) this.pressing(row, action);
    el('span', 'row-what', row).textContent = text;
    this.keycap(action, row);
    return row;
  }

  /** Sitting down is offered by the prompt over the seat; once seated, the column says how to get up. */
  setSeated(seated: boolean): void {
    this.stand.root.classList.toggle('off', !seated);
  }

  /** What can be done with the thing in hand, and what putting it away is called; null with empty hands. */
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

  /** Hides the first-steps hints once the player has moved and looked around. */
  setTaught(taught: boolean): void {
    this.root.classList.toggle('taught', taught);
  }

  /** While something is being chosen for the big screen, the rest gets out of the way. */
  setSharing(on: boolean): void {
    this.root.classList.toggle('sharing', on);
  }

  /** Whether the film's controls are out. */
  setRunning(on: boolean): void {
    this.root.classList.toggle('running', on);
  }

  /** Lights the show's key while the show is running, and says what the key does now. `reel`: it opens what is on the big screen. */
  setShow(running: boolean, sharing: boolean, reel: boolean): void {
    this.share.root.classList.toggle('lit', running);
    const label = sharing ? 'Stop sharing' : reel ? 'On screen' : running ? 'Stop the screen' : 'Share';
    if (this.share.label.textContent !== label) this.share.label.textContent = label;
  }

  /** Redraws every key label for a keyboard layout. */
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

  /** While the player is leaning in to watch, the controls get out of the way. */
  setWatching(watching: boolean): void {
    this.root.classList.toggle('watching', watching);
  }

  /** Shows a key prompt at a point in the world, or hides it. */
  setPrompt(text: string | null, at: Vector3 | null, camera: Camera): void {
    if (!text || !at) { this.prompt.classList.remove('on'); return; }
    projected.copy(at).project(camera);
    if (projected.z > 1) { this.prompt.classList.remove('on'); return; }
    this.promptText.textContent = text;
    // Kept inside the clear middle of the view, away from the corners' furniture.
    const x = Math.min(0.8, Math.max(0.2, (projected.x + 1) / 2)), y = Math.min(0.8, Math.max(0.18, (1 - projected.y) / 2));
    this.prompt.style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px) translate(-50%, -100%)`;
    this.prompt.classList.add('on');
  }

  /** Something held out to the player at `at`, or null for nothing. `no` is whether it can be refused with a key just now. */
  setOffer(text: string | null, at: Vector3 | null, camera: Camera, no = true): void {
    const shown = text !== null && at !== null && projected.copy(at).project(camera).z <= 1;
    this.offer.classList.toggle('on', shown);
    if (!shown) return;
    if (this.offerText.textContent !== text) this.offerText.textContent = text;
    this.offerNo.classList.toggle('off', !no);
    const x = Math.min(0.78, Math.max(0.22, (projected.x + 1) / 2)), y = Math.min(0.75, Math.max(0.2, (1 - projected.y) / 2));
    this.offer.style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px) translate(-50%, 0)`;
  }

  /** While a prop in the hall is in use, the keys and the hints get out of the way. */
  setUsing(on: boolean): void {
    this.root.classList.toggle('using', on);
  }


  /**
   * Shows a chooser at the bottom of the screen, or hides it with `null`.
   * `confirm` labels the interact key; `leave`, if given, labels the back key. `wide` is for long names. `more` are other keys that do
   * something, and `plain` leaves out the arrows, where there is nothing to turn through.
   */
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
  /** The mirror: who you are and everything you have on, one row each, or `null` to put it away. The row at `at` is the one that turns. */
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

  /** Whether the mouse has been let go of in the room: the same key takes hold of it again, to look around. */
  setMouse(free: boolean): void {
    this.mouse.label.textContent = free ? 'Look around' : 'Free mouse';
    this.mouse.root.classList.toggle('lit', free);
  }

  setMic(on: boolean): void {
    this.mic.label.textContent = on ? 'Mic on' : 'Mic off';
    this.mic.root.classList.toggle('lit', on);
  }

  /** The host alone can press the key that decides who may share a screen; everyone sees how it stands. */
  setHost(host: boolean, locked: boolean): void {
    this.root.classList.toggle('hosting', host);
    (this.lockRow as HTMLButtonElement).disabled = !host;
    this.lockLabel.textContent = locked ? 'Only the host' : 'Everyone';
  }

  /** Shows how loud the film's sound is set. */
  setSound(volume: number, muted: boolean): void {
    this.volume.value = String(muted ? 0 : Math.round(volume * 100));
    this.volume.style.setProperty('--at', `${this.volume.value}%`);
  }

  /** Shows how loud the house is set. */
  setHouse(volume: number): void {
    this.house.value = String(Math.round(volume * 100));
    this.house.style.setProperty('--at', `${this.house.value}%`);
  }

  /** The room's code, in the menu beside its invite. `null` hides both. */
  setRoom(code: string | null): void {
    this.roomRow.classList.toggle('off', code === null);
    if (code !== null && this.code.textContent !== code) this.code.textContent = code;
  }

  /** What just happened, in a line that fades by itself. `stay` keeps it until the next one; '' clears it. */
  say(text: string, stay = false): void {
    clearTimeout(this.toastTimer);
    if (text) this.toast.textContent = text;
    this.toast.classList.toggle('on', text !== '');
    if (text && !stay) this.toastTimer = window.setTimeout(() => this.toast.classList.remove('on'), 5000);
  }

  /** What only a shared room has: its code, the microphone, the chat, and who may share. */
  setOnline(online: boolean): void {
    if (!online) this.setRoom(null);
    for (const e of [this.chat.root, this.mic.root, this.lockRow]) e.classList.toggle('off', !online);
    this.root.classList.toggle('online', online);
  }

  setReadout(text: string | null): void {
    this.readout.textContent = text ?? '';
    this.readout.classList.toggle('on', text !== null);
  }
}
