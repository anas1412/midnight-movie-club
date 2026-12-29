const bytes = (text) => new TextEncoder().encode(text);

export async function admits(secret, pass, now = Date.now()) {
  const [until, mark] = (pass ?? '').split('.');
  if (!/^\d{13}$/.test(until) || !/^[\w-]{43}$/.test(mark ?? '') || now >= Number(until)) return false;
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(mark.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), bytes(`room:${until}`));
}
