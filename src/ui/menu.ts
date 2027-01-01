import type { RoomBoard } from '../net/board';
import type { KeptOut } from '../net/protocol';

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
  newCode(): Promise<void>;
  back(): void;
  feedback(): void;
  giveHost(i: number): void;
  giveRemote(i: number | null): void;
  remove(i: number): void;
  letIn(k: string): void;
  setAbout(text: string): void;
  leaf(to: 'invite' | 'about' | 'out'): void;
}

export type MenuStep =
  | { step: 'rest'; title: string; hint: string }
  | { step: 'host' }
  | { step: 'code'; code?: string }
  | { step: 'busy'; text: string }
  | { step: 'pick'; name: string; go: string }
  | { step: 'rooms'; board: RoomBoard; seats: number }
  | { step: 'closing'; others: number }
  | { step: 'invite'; code: string; open: boolean; about: string; out: number }
  | { step: 'about'; about: string }
  | { step: 'out'; out: readonly KeptOut[] }
  | { step: 'inside'; code: string; host: boolean };
