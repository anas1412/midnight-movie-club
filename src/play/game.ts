import type { Ray, Vector3 } from 'three';
import type { Action } from '../core/bindings';
import type { Player } from '../player/controller';
import type { Seat } from '../player/seats';
import type { Bank } from './cointable';
import type { Session } from '../net/session';
import type { Materials } from '../render/materials/library';
import type { GamesRoom } from '../world/games';
import type { HouseSounds } from '../world/sounds';

export interface GameHouse {
  mats: Materials; session: Session; sounds: HouseSounds; bank: Bank;
  players: readonly Player[];
  me(): Player;
  seats: readonly Seat[];
  nameOf(i: number): string;
  key(action: Action): string;
  held(action: Action): boolean;
  wide(): number;
  room: GamesRoom;
}

export interface Game {
  readonly playing: boolean;
  readonly mouse?: boolean;
  readonly still?: boolean;
  readonly zoom?: number;
  readonly facing?: number | null;
  look?(dx: number, dy: number): void;
  press?(down: boolean): void;
  act(action: Action): boolean;
  shot(from: Vector3, at: Vector3): void;
  sit(): void;
  leave(): void;
  rest?(): void;
  takeOver(): void;
  arrived(i: number): void;
  asked?(by: number, move: number, x?: number, y?: number): void;
  point?(ray: Ray, pressed: boolean, other: boolean): boolean;
  hosts?(dt: number): void;
  update(dt: number, keeper: boolean): void;
}

export const lastSeen = (p: Player): { x: number; z: number; floor: number } => (p.remote ? { x: p.remote.x, z: p.remote.z, floor: p.remote.y } : p);
