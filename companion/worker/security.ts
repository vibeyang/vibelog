export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export async function bounded(
  request: Request | Response,
  limit = 100_000,
): Promise<string> {
  if (Number(request.headers.get('content-length')) > limit)
    throw new HttpError('This file is too large.', 413);
  const reader = request.body?.getReader();
  if (!reader) return '';
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new HttpError('This file is too large.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
export async function digest(text: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
async function hmac(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}
export async function sessionCookie(
  secret: string,
  secure = true,
  owner = 'founder',
) {
  const payload = `${owner}.${Date.now() + 30 * 86400_000}`;
  const sig = [
    ...new Uint8Array(
      await crypto.subtle.sign(
        'HMAC',
        await hmac(secret),
        new TextEncoder().encode(payload),
      ),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `vl_session=${payload}.${sig}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure ? '; Secure' : ''}`;
}
export async function authenticated(request: Request, secret: string) {
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('vl_session='))
    ?.slice(11);
  if (!token) return false;
  const [owner, expiry, signature, extra] = token.split('.');
  if (
    !/^(founder|qa-[a-f0-9-]{36})$/.test(owner) ||
    !expiry ||
    Number(expiry) <= Date.now() ||
    !/^[a-f0-9]{64}$/.test(signature || '') ||
    extra
  )
    return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (x) =>
    parseInt(x, 16),
  );
  return (await crypto.subtle.verify(
    'HMAC',
    await hmac(secret),
    bytes,
    new TextEncoder().encode(`${owner}.${expiry}`),
  ))
    ? owner
    : false;
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const target = new URL(request.url);
  return (
    origin === target.origin ||
    ((target.hostname === 'localhost' || target.hostname === '127.0.0.1') &&
      (origin === 'http://127.0.0.1:3240' ||
        origin === 'http://localhost:3240'))
  );
}
export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        ch
      ]!,
  );
}
