/** The server functions are plain JavaScript; this is what the tests use of them. */
declare module '*/api/studio.mjs' {
  export function slip(secret: string, kind: 'own' | 'see', room: string, session: string): string;
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
