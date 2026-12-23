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
    hem?: number;
    turnUps?: boolean;
    /** A braid down the outside of the leg: evening dress. */
    braid?: Fabric;
  };
  shirt?: {
    cloth: Fabric; collar: 'turned' | 'wing';
    /** How far down the arm it goes, 1 being the wrist; 0 for one worn under a jacket, that only shows its cuffs. */
    sleeves: number; cuffs?: 'buttoned' | 'rolled';
    garters?: Fabric;
    /** Cuff links, and their colour. */
    links?: number;
  };
  waistcoat?: { cloth: Fabric; back: Fabric; buttons: { count: number; color: number }; lapels?: Fabric; /** A watch chain, from a buttonhole to one pocket or to both. */ chain?: 'single' | 'double'; /** A playing card up the pocket. */ card?: boolean; /** How high it closes: 0 at the waist, 1 at the collar bones. */ closes: number };
  jersey?: { cloth: Fabric; rib: Fabric; neck: 'roll' | 'v'; sleeves: boolean };
  jacket?: {
    cloth: Fabric; facing: Fabric; lapels: 'notch' | 'peak' | 'shawl';
    buttons: { count: number; color: number }; closes: number;
    /** How far down the arm the sleeves go, 1 being the wrist. */
    sleeves: number;
    pockets?: 'flap' | 'patch'; tails?: boolean; cuffs?: Fabric; handkerchief?: Fabric;
    /** Patches on the elbows; a flower in the lapel. */
    elbows?: Fabric; flower?: Fabric;
  };
  neck?: { kind: 'bow' | 'tie'; cloth: Fabric; /** A pin stuck through it, with a head this colour. */ pin?: number };
  /** A long string of beads, and their colour. */
  beads?: number;
}
