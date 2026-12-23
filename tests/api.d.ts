/** The server functions are plain JavaScript; this is what the tests use of them. */
declare module '*/api/studio.mjs' {
  export function pass(key: string, secret: string, room: string, who: string, now?: number): string;
  export default function handler(req: unknown, res: unknown): void;
}
