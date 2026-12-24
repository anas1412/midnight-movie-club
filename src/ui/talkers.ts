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

interface Mark { el: HTMLElement; name: HTMLElement; row: HTMLElement; until: number;
  /** The name plate as laid out, in pixels: half its width, how far its middle is above the head, and the window it was measured in. */
  half: number; rise: number; window: number;
}

/** Up to this many metres away a name is shown full size; further off it shrinks, to `FAR_SIZE` at the least. */
const NEAR = 3.5, FAR_SIZE = 0.72;

const at = new Vector3(), eye = new Vector3(), spots = [new Vector3(), new Vector3(), new Vector3()];

/**
 * Who is who, and who is talking. Everyone else in view has their name over their head, and a speaker
 * above it while they talk, unless something stands in front of it; whoever is talking, in view or not, is also listed bottom left, above the chat.
 */
export class Talkers {
  private list: HTMLElement;
  private marks = new Map<number, Mark>();

  constructor(corner: HTMLElement, private overlay: HTMLElement, private sight: Sightlines) {
    this.list = document.createElement('div');
    this.list.className = 'talkers';
    corner.prepend(this.list);
  }

  update(voices: Voiced[], camera: Camera, now: number): void {
    const here = new Set<number>();
    for (const v of voices) {
      here.add(v.i);
      let m = this.marks.get(v.i);
      if (!m) m = this.make(v);
      if (v.level > LOUD) m.until = now + HOLD;
      const talking = now < m.until;
      if (m.name.textContent !== v.name) { m.name.textContent = v.name; m.window = 0; m.row.lastChild!.textContent = v.name; }
      m.row.classList.toggle('on', talking);
      this.place(m, v, talking, camera, now);
    }
    for (const [i, m] of this.marks) if (!here.has(i)) { this.sight.look(i, null); m.el.remove(); m.row.remove(); this.marks.delete(i); }
  }

  private make(v: Voiced): Mark {
    const row = document.createElement('div');
    row.className = 'talker';
    row.append(icon('sound'), document.createElement('span'));
    // Kept in seat order, so the list does not reshuffle as people take turns.
    const after = [...this.marks.entries()].filter(([j]) => j > v.i).sort(([a], [b]) => a - b)[0];
    this.list.insertBefore(row, after ? after[1].row : null);
    const el = document.createElement('div');
    el.className = 'name-tag';
    const speaker = document.createElement('div'), name = document.createElement('div');
    speaker.className = 'talk-mark';
    speaker.append(icon('sound'));
    name.className = 'name-plate';
    el.append(speaker, name);
    // Under the rest of the overlay: a name never covers a prompt or the chat.
    this.overlay.prepend(el);
    const m: Mark = { el, name, row, until: 0, half: 0, rise: 0, window: 0 };
    this.marks.set(v.i, m);
    return m;
  }

  /** The name stands centred over the top of the head, hat, ears and horns included, and follows it. */
  private place(m: Mark, v: Voiced, talking: boolean, camera: Camera, now: number): void {
    const c = v.character;
    if (!c || !v.visible) { this.hide(m, v.i); return; }
    c.rig.bone('head').getWorldPosition(at);
    at.y += c.crown;
    const away = at.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)), size = Math.max(FAR_SIZE, Math.min(1, NEAR / away));
    at.project(camera);
    if (at.z > 1 || Math.abs(at.x) > 1.2 || Math.abs(at.y) > 1.2) { this.hide(m, v.i); return; }
    // Laid out again only when the name or the window changes.
    if (m.window !== innerWidth && m.name.offsetWidth) {
      m.half = m.name.offsetWidth / 2; m.rise = m.el.offsetHeight - m.name.offsetTop - m.name.offsetHeight / 2; m.window = innerWidth;
    }
    const x = ((at.x + 1) / 2) * innerWidth, y = ((1 - at.y) / 2) * innerHeight;
    this.sight.look(v.i, spotsOf(x, y - m.rise * size, m.half * size, at.z, camera, spots));
    m.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${size})`;
    // Of two that overlap, the nearer guest's is in front.
    m.el.style.zIndex = String(-Math.round(away * 10));
    m.el.classList.toggle('talking', talking);
    m.el.classList.toggle('on', this.sight.clear(v.i, now));
  }

  private hide(m: Mark, i: number): void {
    this.sight.look(i, null);
    m.el.classList.remove('on');
  }
}
