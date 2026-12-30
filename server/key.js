const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export async function opens(key, request) {
  const [right, given] = await Promise.all([digest(`Bearer ${key ?? ''}`), digest(request.headers.get('Authorization') ?? '')]);
  return (key ?? '').length >= 16 && right.every((n, i) => n === given[i]);
}
