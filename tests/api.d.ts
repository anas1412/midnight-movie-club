declare module '*/api/studio.mjs' {
  export function slip(secret: string, kind: 'own' | 'see', room: string, session: string): string;
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
declare module '*/api/_user.mjs' {
  interface User { id: string; name: string }
  export const USER_COOKIE: string;
  export function seal(user: User, secret: string): string;
  export function roomPass(): string | null;
  export function visitPass(user: { id: string; name: string }): string | null;
  export function whoIs(req: { headers: Record<string, string | undefined> }): User | null;
}
declare module '*/api/coins.mjs' {
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
declare module '*/api/wardrobe.mjs' {
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
declare module '*/api/auth/[step].mjs' {
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
