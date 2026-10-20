import { Journal } from './journal';
import {
  authenticated,
  bounded,
  digest,
  escapeHtml,
  HttpError,
  json,
  sameOrigin,
  sessionCookie,
} from './security';
import type { JournalState, PublicStory } from '../src/types';
import { routeAgentRequest } from 'agents';
import { VibeVoice } from './cloud-voice';
export { VibeVoice };
export { Journal };

const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'X-Robots-Tag': 'noindex, nofollow',
};
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const response = await route(request, env);
      const result = new Response(response.body, response);
      Object.entries(headers).forEach(([k, v]) => result.headers.set(k, v));
      return result;
    } catch (e) {
      return json(
        {
          error:
            e instanceof HttpError
              ? e.message
              : 'Something went wrong. Please try again.',
        },
        e instanceof HttpError ? e.status : 500,
      );
    }
  },
} satisfies ExportedHandler<Env>;
async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path.startsWith('/agents/')) {
    const owner = await authenticated(request, env.SESSION_SECRET);
    const match = path.match(
      /^\/agents\/vibe-voice\/((?:founder|qa-[a-f0-9-]{36}))__([a-f0-9-]{36})$/,
    );
    if (!owner || !match || match[1] !== owner || !sameOrigin(request))
      throw new HttpError('Not allowed.', 403);
    return (
      (await routeAgentRequest(request, env)) ||
      json({ error: 'Not found' }, 404)
    );
  }
  let journal = env.JOURNAL.get(env.JOURNAL.idFromName('founder'));
  const internal = (pathname: string) =>
    journal.fetch(new Request(new URL(pathname, url.origin)));
  if (path === '/api/health')
    return json({ status: 'ok', version: env.VERSION, preview: true });
  if (path === '/api/public') return internal('/internal/public');
  if (path.startsWith('/story/')) {
    const id = path.slice(7);
    if (!/^[a-f0-9-]{36}$/.test(id))
      throw new HttpError('Story not found.', 404);
    const s = await (
      await internal(`/internal/public?id=${id}`)
    ).json<PublicStory | null>();
    if (!s) throw new HttpError('Story not found.', 404);
    const publicMedia = s.mediaIds
      .map((mid) => {
        const info = s.media?.find((m) => m.id === mid);
        const src = `/media/${s.id}/${mid}`;
        if (info?.type.startsWith('video/'))
          return `<video controls preload="metadata" src="${src}"></video>`;
        if (info?.type.startsWith('audio/'))
          return `<audio controls src="${src}"></audio>`;
        return `<figure><img src="${src}" alt="Story image" loading="lazy">${info?.generated ? '<figcaption>AI illustration</figcaption>' : ''}</figure>`;
      })
      .join('');
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(s.title)} · Vibe Log</title><meta name="description" content="${escapeHtml(s.excerpt)}"><link rel="stylesheet" href="/story.css"><body><nav><a href="/world">vibe<span>log</span></a></nav><main><p class="date">${new Date(s.publishedAt).toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric' })}</p><h1>${escapeHtml(s.title)}</h1>${publicMedia}${s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}<footer>From my world. Shared with you.</footer></main></body></html>`;
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  if (path.startsWith('/media/')) {
    const [, , storyId, mediaId] = path.split('/');
    const s = await (
      await internal(`/internal/public?id=${encodeURIComponent(storyId)}`)
    ).json<PublicStory | null>();
    if (!s?.mediaIds.includes(mediaId))
      throw new HttpError('Image not found.', 404);
    return asset(env, mediaId);
  }
  if (path === '/api/unlock') {
    if (request.method !== 'POST' || !sameOrigin(request))
      throw new HttpError('Not allowed.', 403);
    const rate = await env.LIMITER.limit({
      key: `unlock:${request.headers.get('cf-connecting-ip') || 'local'}`,
    });
    if (!rate.success)
      throw new HttpError('Please wait before trying again.', 429);
    const { key } = JSON.parse(await bounded(request, 1000));
    if (
      typeof key !== 'string' ||
      !env.PREVIEW_ACCESS_HASH ||
      (await digest(key)) !== env.PREVIEW_ACCESS_HASH
    )
      throw new HttpError('That access code didn’t work.', 401);
    const response = json({ ok: true });
    response.headers.set(
      'Set-Cookie',
      await sessionCookie(env.SESSION_SECRET, url.protocol === 'https:'),
    );
    return response;
  }
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
  const owner = await authenticated(request, env.SESSION_SECRET);
  if (!owner)
    throw new HttpError('Open your private preview link to continue.', 401);
  journal = env.JOURNAL.get(env.JOURNAL.idFromName(owner));
  if (path === '/api/voice/config') {
    if (!sameOrigin(request)) throw new HttpError('Not allowed.', 403);
    const response = await journal.fetch(request);
    if (!response.ok) return response;
    const data = await response.json<{ threadId: string }>();
    return json({ name: `${owner}__${data.threadId}` });
  }
  if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request))
    throw new HttpError('Not allowed.', 403);
  const rate = await env.LIMITER.limit({ key: 'owner' });
  if (!rate.success)
    throw new HttpError('Give it a moment, then try again.', 429);
  if (path === '/api/logout') {
    const r = json({ ok: true });
    r.headers.set(
      'Set-Cookie',
      'vl_session=; HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=0',
    );
    return r;
  }
  if (path.startsWith('/api/media/') && path !== '/api/media/register')
    return asset(env, path.slice('/api/media/'.length));
  if (path === '/api/upload') {
    if (request.method !== 'POST') throw new HttpError('Not allowed.', 405);
    const length = Number(request.headers.get('content-length'));
    if (!length || length > 12_000_000)
      throw new HttpError('Choose a file smaller than 12 MB.', 413);
    const type = request.headers.get('content-type') || '';
    if (
      ![
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
        'video/mp4',
        'video/webm',
        'audio/mpeg',
        'audio/mp4',
        'audio/wav',
        'audio/webm',
      ].includes(type)
    )
      throw new HttpError('Choose an image, audio clip, or MP4 video.');
    const id = crypto.randomUUID();
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 12_000_000)
      throw new HttpError('Choose a file smaller than 12 MB.', 413);
    await env.MEDIA.put(id, bytes, { httpMetadata: { contentType: type } });
    const name = decodeURIComponent(
      request.headers.get('x-file-name') || 'Attachment',
    ).slice(0, 180);
    return journal.fetch(
      new Request(new URL('/api/media/register', url.origin), {
        method: 'POST',
        body: JSON.stringify({ id, name, type }),
      }),
    );
  }
  if (
    request.method !== 'POST' &&
    !['/api/state', '/api/export'].includes(path)
  )
    throw new HttpError('Not allowed.', 405);
  return journal.fetch(request);
}
async function asset(env: Env, id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new HttpError('File not found.', 404);
  const object = await env.MEDIA.get(id);
  if (!object) throw new HttpError('File not found.', 404);
  const h = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  object.writeHttpMetadata(h);
  return new Response(object.body, { headers: h });
}
