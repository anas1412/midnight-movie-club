const bytes = (text) => new TextEncoder().encode(text);

async function signed(secret, mark, text) {
  if (!/^[\w-]{43}$/.test(mark ?? '')) return false;
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(mark.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), bytes(text));
}

export async function admits(secret, pass, now = Date.now()) {
  const [until, mark] = (pass ?? '').split('.');
  return /^\d{13}$/.test(until) && now < Number(until) && signed(secret, mark, `room:${until}`);
}

export async function whose(secret, pass) {
  const [until, , account, mark] = (pass ?? '').split('.');
  return /^[\w-]{22}$/.test(account ?? '') && (await signed(secret, mark, `whose:${until}:${account}`)) ? account : '';
}
