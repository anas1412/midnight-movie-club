import { Vector3, type Camera } from 'three';
import { spotsOf, type Sightlines } from '../render/sightlines';
import type { Character } from '../characters/character';
import { icon } from './icons';

/** Loudness above which someone counts as talking. */
const LOUD = 0.15;
/** How long someone still counts as talking after they fall quiet: words have gaps, the marks should not blink. */
const HOLD = 450;

/** One person's voice this frame. `character` is null for the player themself: nothing over their own head. */
export interface Voiced { i: number; name: string; level: number; character: Character | null; visible: boolean }

interface Mark { el: HTMLElement; plate: HTMLElement; name: HTMLElement; until: number;
  /** The name plate as laid out, in pixels: half its width, how far its middle is above the head, and the window it was measured in. */
  half: number; rise: number; window: number;
}

/** Up to this many metres away a name is shown full size; further off it shrinks, to `FAR_SIZE` at the least. */
const NEAR = 3.5, FAR_SIZE = 0.85;
/** You are looking at a guest while they are this near the middle of the view (1 = its top edge) and this near you, in metres. */
const LOOK = 0.42, LOOK_FROM = 5;

const at = new Vector3(), eye = new Vector3(), spots = [new Vector3(), new Vector3(), new Vector3()];

/**
 * Who is who, and who is talking: a guest's name is over their head while they talk, and while you look
 * at them, unless something stands in front of it. The menu lights up whoever is talking, in view or not.
 */
export class Talkers {
  private marks = new Map<number, Mark>();
  /** Whom the player is looking at, or -1: the guest nearest the middle of the view. */
  private looked = -1;

  constructor(private overlay: HTMLElement, private sight: Sightlines) {}

  update(voices: Voiced[], camera: Camera, now: number): void {
    const here = new Set<number>();
    let nearest = LOOK, looked = -1;
    for (const v of voices) {
      here.add(v.i);
      let m = this.marks.get(v.i);
      if (!m) m = this.make(v);
      if (v.level > LOUD) m.until = now + HOLD;
      const talking = now < m.until;
      if (m.name.textContent !== v.name) { m.name.textContent = v.name; m.window = 0; }
      const off = this.place(m, v, talking, camera, now);
      if (off < nearest) { nearest = off; looked = v.i; }
    }
    this.looked = looked;
    for (const [i, m] of this.marks) if (!here.has(i)) { this.sight.look(i, null); m.el.remove(); this.marks.delete(i); }
  }

  private make(v: Voiced): Mark {
    const el = document.createElement('div');
    el.className = 'name-tag';
    const plate = document.createElement('div'), name = document.createElement('span');
    plate.className = 'name-plate';
    plate.append(icon('sound'), name);
    el.append(plate);
    // Under the rest of the overlay: a name never covers a prompt or the chat.
    this.overlay.prepend(el);
    const m: Mark = { el, plate, name, until: 0, half: 0, rise: 0, window: 0 };
    this.marks.set(v.i, m);
    return m;
  }

  /**
   * The name stands centred over the top of the head, hat, ears and horns included, and follows it.
   * Returns how far the guest is from the middle of the view, 1 being its top edge; more for one too far off to be looked at.
   */
  private place(m: Mark, v: Voiced, talking: boolean, camera: Camera, now: number): number {
    const c = v.character;
    if (!c || !v.visible) { this.hide(m, v.i); return Infinity; }
    c.rig.bone('head').getWorldPosition(at);
    at.y += c.crown;
    const away = at.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)), size = Math.max(FAR_SIZE, Math.min(1, NEAR / away));
    at.project(camera);
    if (at.z > 1 || Math.abs(at.x) > 1.2 || Math.abs(at.y) > 1.2) { this.hide(m, v.i); return Infinity; }
    const off = away > LOOK_FROM ? Infinity : Math.hypot((at.x * innerWidth) / innerHeight, at.y);
    // Laid out again only when the name or the window changes.
    if (m.window !== innerWidth && m.plate.offsetWidth) {
      m.half = m.plate.offsetWidth / 2; m.rise = m.el.offsetHeight - m.plate.offsetTop - m.plate.offsetHeight / 2; m.window = innerWidth;
    }
    const x = ((at.x + 1) / 2) * innerWidth, y = ((1 - at.y) / 2) * innerHeight;
    this.sight.look(v.i, spotsOf(x, y - m.rise * size, m.half * size, at.z, camera, spots));
    m.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${size})`;
    // Of two that overlap, the nearer guest's is in front.
    m.el.style.zIndex = String(-Math.round(away * 10));
    m.el.classList.toggle('talking', talking);
    m.el.classList.toggle('on', (talking || this.looked === v.i) && this.sight.clear(v.i, now));
    return off;
  }

  private hide(m: Mark, i: number): void {
    this.sight.look(i, null);
    m.el.classList.remove('on');
  }
}
