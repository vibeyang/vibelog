import { readFileSync, writeFileSync } from 'node:fs';
import { createHmac, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const base = process.env.VIBELOG_TEST_URL || 'http://127.0.0.1:3241';
const secrets = JSON.parse(
  readFileSync('/tmp/vibelog-preview-secrets.json', 'utf8'),
);
const owner = `qa-${randomUUID()}`;
const payload = `${owner}.${Date.now() + 3600000}`;
const cookie = `vl_session=${payload}.${createHmac('sha256', secrets.SESSION_SECRET).update(payload).digest('hex')}`;
async function request(path, body, auth = true) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(auth ? { cookie } : {}),
      origin: base,
      'content-type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  return { response, data };
}
assert.equal(
  (await request('/api/state', undefined, false)).response.status,
  401,
);
let { data: thread } = await request('/api/thread', {});
assert.ok(thread.id);
let result = await request('/api/chat', {
  threadId: thread.id,
  id: randomUUID(),
  text: 'This is a synthetic software test. In the fictional example, I walked for ten minutes this morning without my phone and noticed the quiet street. Please acknowledge in one sentence.',
});
assert.equal(result.response.status, 200, JSON.stringify(result.data));
assert.equal(result.data.messages.length, 2);
assert.ok(result.data.messages[1].text.length > 10);
let draft = await request('/api/compose', { threadId: thread.id });
assert.equal(draft.response.status, 200, JSON.stringify(draft.data));
assert.ok(draft.data.title);
let stale = await request('/api/publish', {
  threadId: thread.id,
  revision: 0,
  publish: true,
});
assert.equal(stale.response.status, 409);
let publish = await request('/api/publish', {
  threadId: thread.id,
  revision: draft.data.revision,
  publish: true,
});
assert.equal(publish.response.status, 200);
assert.ok(publish.data.published);
await request('/api/story', {
  threadId: thread.id,
  title: 'An edited draft',
  paragraphs: ['This edit is still private.'],
});
const state = (await request('/api/state')).data;
assert.notEqual(
  state.threads[0].story.title,
  state.threads[0].story.published.title,
);
assert.equal(
  (await request('/api/public', undefined, false)).data.some(
    (s) => s.id === draft.data.id,
  ),
  false,
  'QA workspace must not enter founder public world',
);
const voice = await request('/api/voice/config', { threadId: thread.id });
assert.equal(voice.response.status, 200);
assert.match(voice.data.name, /^qa-/);
writeFileSync(
  '/tmp/vibelog-qa-session.json',
  JSON.stringify({ base, cookie, threadId: thread.id, name: voice.data.name }),
);
console.log(
  JSON.stringify({
    url: base,
    passed: [
      'private auth',
      'real AI reply',
      'real story composition',
      'revision conflict',
      'publication snapshot',
      'draft isolation',
      'workspace isolation',
      'voice configuration',
    ],
    reply: result.data.messages[1].text,
    story: draft.data.title,
  }),
);
