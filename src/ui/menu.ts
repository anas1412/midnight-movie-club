export interface MenuActions {
  host(): void;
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
  | { step: 'invite'; code: string }
  | { step: 'inside'; code: string };
