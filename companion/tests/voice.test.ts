import test from 'node:test';
import assert from 'node:assert/strict';
import { PhraseTranscriber, wav } from '../worker/phrase-transcriber';
const tick = () => new Promise((r) => setTimeout(r, 5));
test('silence is never submitted as speech; one completed phrase produces one transcript', async () => {
  let calls = 0;
  const transcripts: string[] = [];
  const provider = new PhraseTranscriber(async (audio) => {
    calls++;
    const bytes = Buffer.from(audio, 'base64');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    return { text: 'A synthetic spoken phrase.' };
  });
  const session = provider.createSession({
    onUtterance: (t) => transcripts.push(t),
  });
  for (let i = 0; i < 100; i++) session.feed(new ArrayBuffer(640));
  await tick();
  assert.equal(calls, 0);
  const tone = new Int16Array(320);
  for (let i = 0; i < tone.length; i++) tone[i] = Math.sin(i * 0.2) * 12000;
  for (let i = 0; i < 30; i++) session.feed(tone.buffer);
  for (let i = 0; i < 60; i++) session.feed(new ArrayBuffer(640));
  await tick();
  assert.equal(calls, 1);
  assert.deepEqual(transcripts, ['A synthetic spoken phrase.']);
  session.close();
});
test('closing a session releases buffered audio and never emits a late transcript', async () => {
  let delivered = false;
  const session = new PhraseTranscriber(async () => ({
    text: 'late',
  })).createSession({
    onUtterance: () => {
      delivered = true;
    },
  });
  session.close();
  session.feed(new Int16Array(16000).fill(15000).buffer);
  await tick();
  assert.equal(delivered, false);
});
test('PCM is wrapped as mono 16 kHz signed 16-bit WAV', () => {
  const data = wav([new Uint8Array(640)]);
  const view = new DataView(data.buffer);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 640);
});
