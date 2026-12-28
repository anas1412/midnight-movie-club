declare module '*/api/studio.mjs' {
  export function slip(secret: string, kind: 'own' | 'see', room: string, session: string): string;
  export default function handler(req: unknown, res: unknown): Promise<void>;
}
