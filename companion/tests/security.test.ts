import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticated,
  bounded,
  escapeHtml,
  sameOrigin,
  sessionCookie,
} from '../worker/security';
import { publicSnapshot } from '../worker/publication';
import type { Story } from '../src/types';
const secret = 'synthetic-test-secret-not-a-real-key';
test('signed session validates; tampering, wrong key and missing cookies fail closed', async () => {
  const cookie = await sessionCookie(secret);
  assert.equal(
    await authenticated(
      new Request('https://preview.example', { headers: { cookie } }),
      secret,
    ),
    'founder',
  );
  assert.equal(
    await authenticated(
      new Request('https://preview.example', {
        headers: { cookie: cookie.replace('founder', 'intruder') },
      }),
      secret,
    ),
    false,
  );
  assert.equal(
    await authenticated(
      new Request('https://preview.example', { headers: { cookie } }),
      'other-secret',
    ),
    false,
  );
  assert.equal(
    await authenticated(new Request('https://preview.example'), secret),
    false,
  );
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  assert.match(cookie, /Secure/);
});
test('cross-origin writes and missing origin are rejected', () => {
  assert.equal(
    sameOrigin(
      new Request('https://preview.example/api/chat', {
        headers: { origin: 'https://evil.example' },
      }),
    ),
    false,
  );
  assert.equal(
    sameOrigin(new Request('https://preview.example/api/chat')),
    false,
  );
  assert.equal(
    sameOrigin(
      new Request('https://preview.example/api/chat', {
        headers: { origin: 'https://preview.example' },
      }),
    ),
    true,
  );
});
test('stream body limit works without trusting Content-Length', async () => {
  assert.equal(await bounded(new Response('hello'), 5), 'hello');
  await assert.rejects(() => bounded(new Response('too long'), 3), /too large/);
});
test('published snapshots are immutable projections, not live draft references', () => {
  const story = {
    id: 'synthetic-story',
    title: 'A small walk',
    excerpt: 'I went outside.',
    paragraphs: ['I went outside.'],
    tags: [],
    mediaIds: [],
    at: '2026-10-20',
    revision: 1,
    secretNote: 'never public',
  } satisfies Story & { secretNote: string };
  const snapshot = publicSnapshot(story, 1);
  story.paragraphs[0] = 'Private revision';
  assert.equal(snapshot.paragraphs[0], 'I went outside.');
  assert.equal('secretNote' in snapshot, false);
  assert.throws(() => publicSnapshot(story, 0), /changed/);
});
test('HTML stories cannot execute author-supplied markup', () => {
  assert.equal(
    escapeHtml('<script>"&\'</script>'),
    '&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;',
  );
});

test('public media preserves AI labels and excludes private filenames or unrelated uploads', () => {
  const story: Story = {
    id: 'story',
    title: 'Title',
    excerpt: 'Text',
    paragraphs: ['Text'],
    tags: [],
    mediaIds: ['chosen'],
    at: '2026-10-20',
    revision: 1,
  };
  const output = publicSnapshot(story, 1, '2026-10-20', [
    {
      id: 'chosen',
      name: 'private-file-name.png',
      type: 'image/png',
      generated: true,
    },
    { id: 'other', name: 'private.png', type: 'image/png' },
  ]);
  assert.deepEqual(output.media, [
    { id: 'chosen', type: 'image/png', generated: true },
  ]);
});
