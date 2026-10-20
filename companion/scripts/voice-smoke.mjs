import WebSocket from 'ws';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const session = JSON.parse(
  readFileSync('/tmp/vibelog-qa-session.json', 'utf8'),
);
const audio = readFileSync('/tmp/vibelog-voice-synthetic.pcm');
let bytes = 0,
  transcripts = [],
  started = false,
  timer,
  closed = false;
const socket = new WebSocket(
  session.base.replace('https:', 'wss:') + '/agents/vibe-voice/' + session.name,
  { headers: { Cookie: session.cookie, Origin: session.base } },
);
const finish = (error) => {
  if (closed) return;
  closed = true;
  clearInterval(timer);
  clearTimeout(timeout);
  socket.send(JSON.stringify({ type: 'end_call' }));
  socket.close();
  setTimeout(() => socket.terminate(), 500);
  if (error) {
    console.error(error);
    process.exitCode = 1;
  } else
    console.log(
      JSON.stringify({
        passed: [
          'voice websocket authorization',
          'speech recognition',
          'AI voice reply',
          'synthesized audio',
        ],
        audioBytes: bytes,
        transcripts,
      }),
    );
};
const timeout = setTimeout(
  () =>
    finish('Voice smoke timed out: ' + JSON.stringify({ bytes, transcripts })),
  60000,
);
socket.on('open', () => socket.send(JSON.stringify({ type: 'start_call' })));
socket.on('unexpected-response', (_, r) =>
  finish('Voice upgrade returned ' + r.statusCode),
);
socket.on('error', (e) => finish(e.message));
socket.on('message', (data, binary) => {
  if (binary) {
    bytes += data.length;
    return;
  }
  const event = JSON.parse(data.toString());
  if (event.type === 'status') console.log('voice status:', event.status);
  if (event.type === 'error') {
    finish(JSON.stringify(event));
    return;
  }
  if (event.type === 'transcript')
    transcripts.push({ role: event.role, text: event.text });
  if (event.type === 'transcript_end')
    transcripts.push({ role: 'assistant', text: event.text });
  if (event.type === 'status' && event.status === 'listening' && !started) {
    started = true;
    let i = 0;
    timer = setInterval(() => {
      const chunk =
        i < audio.length ? audio.subarray(i, i + 640) : Buffer.alloc(640);
      i += 640;
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk);
      if (i > audio.length + 16000 * 2 * 4) {
        clearInterval(timer);
      }
    }, 20);
  }
  if (bytes > 0 && transcripts.some((t) => t.role === 'assistant'))
    setTimeout(() => finish(), 1500);
});
