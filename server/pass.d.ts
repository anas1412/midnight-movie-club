export function admits(secret: string, pass: string | null, now?: number): Promise<boolean>;
export function whose(secret: string, pass: string | null): Promise<string>;
