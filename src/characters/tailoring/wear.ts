/** What a guest wears, as they would tell it to a tailor. */

export type Weave = 'worsted' | 'herringbone' | 'flannel' | 'poplin' | 'satin' | 'quilted' | 'velvet' | 'knit' | 'fairisle' | 'rib' | 'gold' | 'pearl';

export interface Fabric {
  weave: Weave;
  color: number;
  /** Woven stripes running down the cloth: their colour, how far apart they are and how wide, in metres. */
  stripe?: { color: number; gap: number; width: number };
}

export interface Wear {
  /** Cut for a woman: the form keeps the waist it finds instead of going straight past it, and has a bust standing this far out, in metres. */
  bust?: number;
  /** A skirt from the waist: to just below the knee, or `long`, to the ankle. In knife pleats, or with none, cut in flared gores. */
  skirt?: { cloth: Fabric; pleats: number; long?: boolean };
  trousers?: {
    cloth: Fabric;
    /** How much fuller than usual the legs are cut, in metres. */
    full?: number;
    /** Height of the hem from the floor, for guests whose bare shanks show. */
    hem?: number; /** Cut to break on a shoe and not on a bare foot. */ clear?: boolean;
    turnUps?: boolean;
    /** A braid down the outside of the leg: evening dress. */
    braid?: Fabric;
  };
  shirt?: {
    cloth: Fabric; collar: 'turned' | 'wing';
    /** How far down the arm it goes, 1 being the wrist; 0 for one worn under a jacket, that only shows its cuffs. */
    sleeves: number; cuffs?: 'buttoned' | 'rolled';
    /** Cuff links, and their colour. */
    links?: number;
  };
  waistcoat?: { cloth: Fabric; back: Fabric; buttons: { count: number; color: number }; lapels?: Fabric; /** A watch chain, from a buttonhole to one pocket or to both. */ chain?: 'single' | 'double'; /** How high it closes: 0 at the waist, 1 at the collar bones. */ closes: number };
  jersey?: { cloth: Fabric; rib: Fabric; neck: 'roll' | 'v'; sleeves: boolean };
  jacket?: {
    cloth: Fabric; facing: Fabric; lapels: 'notch' | 'peak' | 'shawl';
    buttons: { count: number; color: number }; closes: number;
    /** How far down the arm the sleeves go, 1 being the wrist. */
    sleeves: number;
    pockets?: 'flap' | 'patch'; tails?: boolean; cuffs?: Fabric; handkerchief?: Fabric;
    /** Patches on the elbows; a flower in the lapel. */
    elbows?: Fabric; flower?: Fabric;
    /** Fastened with loops of cord across the front instead of buttons. */
    frogs?: Fabric;
    /** One front laps far over the other, with two columns of buttons. */
    double?: boolean;
    /** Long: sewn on at the waist and hanging to `hem` from the floor, split up the back where the tail comes through, `wide` to each side of the middle at the height `at`. Needs the bones of a skirt (cast/build.ts). */
    long?: { hem: number; at: number; wide: number };
    /** What makes a coat a trench coat: straps on the shoulders and cuffs, a flap over the chest, a cape over the shoulder blades and a belt with this buckle. */
    trench?: { buckle: Fabric };
  };
  /** Worn in place of the paws, not over them (worn.ts). Any guest can wear any of these. */
  shoes?: {
    kind: 'laced' | 'boot' | 'strap' | 'slipper'; color: number; sock: number;
    /** Patent leather. */ shine?: boolean;
    /** Height of the heel, in metres. */ heel?: number;
    /** A seam across the toe. */ cap?: boolean;
    sole?: number; lace?: number;
    /** Gold piping and a crest. */ trim?: number;
  };
  gloves?: { color: number; /** Smooth leather rather than cotton or suede. */ shine?: boolean };
  neck?: { kind: 'bow' | 'tie' | 'cravat'; cloth: Fabric; /** A pin stuck through it, with a head this colour. */ pin?: number };
  /** A flower pinned to the breast of whatever is outermost; one in a lapel is the jacket's own. */
  pinned?: Fabric;
  /** A long scarf, once round the neck and hanging open down the front, over everything. */
  scarf?: Fabric;
  /** A long string of beads, and their colour. */
  beads?: number;
}
