export type Weave = 'worsted' | 'herringbone' | 'flannel' | 'poplin' | 'satin' | 'quilted' | 'velvet' | 'knit' | 'fairisle' | 'rib' | 'gold' | 'pearl';

export interface Fabric {
  weave: Weave;
  color: number;
  stripe?: { color: number; gap: number; width: number };
}

export interface Wear {
  bust?: number;
  skirt?: { cloth: Fabric; pleats: number; long?: boolean };
  trousers?: {
    cloth: Fabric;
    full?: number;
    hem?: number; clear?: boolean;
    turnUps?: boolean;
    braid?: Fabric;
  };
  shirt?: {
    cloth: Fabric; collar: 'turned' | 'wing';
    sleeves: number; cuffs?: 'buttoned' | 'rolled';
    links?: number;
  };
  waistcoat?: { cloth: Fabric; back: Fabric; buttons: { count: number; color: number }; lapels?: Fabric; chain?: 'single' | 'double'; closes: number };
  jersey?: { cloth: Fabric; rib: Fabric; neck: 'roll' | 'v'; sleeves: boolean };
  jacket?: {
    cloth: Fabric; facing: Fabric; lapels: 'notch' | 'peak' | 'shawl';
    buttons: { count: number; color: number }; closes: number;
    sleeves: number;
    pockets?: 'flap' | 'patch'; tails?: boolean; cuffs?: Fabric; handkerchief?: Fabric;
    elbows?: Fabric; flower?: Fabric;
    frogs?: Fabric;
    double?: boolean;
    long?: { hem: number; at: number; wide: number };
    trench?: { buckle: Fabric };
  };
  shoes?: {
    kind: 'laced' | 'boot' | 'strap' | 'slipper'; color: number; sock: number;
    shine?: boolean;
    heel?: number;
    cap?: boolean;
    sole?: number; lace?: number;
    trim?: number;
  };
  gloves?: { color: number; shine?: boolean };
  neck?: { kind: 'bow' | 'tie' | 'cravat'; cloth: Fabric; pin?: number };
  pinned?: Fabric;
  scarf?: Fabric;
  beads?: number;
}
