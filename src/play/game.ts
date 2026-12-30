import type { Vector3 } from 'three';
import type { Action } from '../core/bindings';
import type { Player } from '../player/controller';
import type { Seat } from '../player/seats';
import type { Session } from '../net/session';
import type { Materials } from '../render/materials/library';
import type { HouseSounds } from '../world/sounds';

export interface GameHouse {
  mats: Materials; session: Session; sounds: HouseSounds;
  players: readonly Player[];
  me(): Player;
  seats: readonly Seat[];
  nameOf(i: number): string;
  key(action: Action): string;
}

export interface Game {
  readonly playing: boolean;
  act(action: Action): boolean;
  shot(from: Vector3, at: Vector3): void;
  sit(): void;
  leave(): void;
  takeOver(): void;
  arrived(i: number): void;
  asked(by: number, move: number): void;
  update(dt: number, keeper: boolean): void;
}
