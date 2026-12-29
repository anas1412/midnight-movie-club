import type { RoomBoard } from '../net/board';

export interface MenuActions {
  host(open: boolean): void;
  setPublic(on: boolean): void;
  page(by: -1 | 1): void;
  find(text: string): void;
  quit(): void;
  join(code: string): void;
  turn(by: -1 | 1): void;
  confirm(): void;
  copyLink(): void;
  back(): void;
  leave(): void;
  feedback(): void;
  giveHost(i: number): void;
  giveRemote(i: number | null): void;
}

export type MenuStep =
  | { step: 'rest'; title: string; hint: string }
  | { step: 'host' }
  | { step: 'code'; code?: string }
  | { step: 'busy'; text: string }
  | { step: 'pick'; name: string; go: string }
  | { step: 'rooms'; board: RoomBoard; seats: number }
  | { step: 'closing'; others: number }
  | { step: 'invite'; code: string; open: boolean }
  | { step: 'inside'; code: string; host: boolean };
