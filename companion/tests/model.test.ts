import test from 'node:test';
import assert from 'node:assert/strict';
import { completionText } from '../worker/model';
test('Workers AI JSON mode may return an object instead of a JSON string', () => {
  const draft = {
    title: 'A walk',
    excerpt: 'Ten minutes outside.',
    paragraphs: ['I went for a walk.'],
    tags: [],
  };
  assert.deepEqual(
    JSON.parse(completionText({ response: draft }, true)),
    draft,
  );
  assert.deepEqual(
    JSON.parse(completionText({ response: JSON.stringify(draft) }, true)),
    draft,
  );
});
test('empty or malformed provider replies cannot become successful stories', () => {
  assert.throws(() => completionText({ response: '' }));
  assert.throws(() =>
    completionText({ response: { title: 'Incomplete' } }, true),
  );
});
test('a missing title is derived only from the actual story, without inventing facts', () => {
  const draft = JSON.parse(
    completionText(
      {
        response: {
          title: '',
          excerpt: '',
          paragraphs: ['I walked for ten minutes without my phone.'],
          tags: [''],
        },
      },
      true,
    ),
  );
  assert.equal(draft.title, 'I walked for ten minutes without my phone.');
  assert.equal(draft.excerpt, draft.paragraphs[0]);
  assert.deepEqual(draft.tags, []);
});
