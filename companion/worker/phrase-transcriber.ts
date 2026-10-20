import type {
  Transcriber,
  TranscriberSession,
  TranscriberSessionOptions,
} from '@cloudflare/voice';
import { z } from 'zod';
export function wav(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((n, c) => n + c.byteLength, 0),
    out = new Uint8Array(44 + size),
    view = new DataView(out.buffer);
  const label = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[offset + i] = s.charCodeAt(i);
  };
  label(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  label(8, 'WAVE');
  label(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, size, true);
  let at = 44;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}
// Audio lives only in this bounded buffer; the journal stores its transcription.
export class PhraseTranscriber implements Transcriber {
  constructor(
    private transcribe: (
      audio: string,
      signal: AbortSignal,
    ) => Promise<unknown>,
  ) {}
  createSession(options?: TranscriberSessionOptions): TranscriberSession {
    let chunks: Uint8Array[] = [],
      bytes = 0,
      quiet = 0,
      active = false,
      closed = false;
    let chain = Promise.resolve();
    const abort = new AbortController();
    const finish = () => {
      if (!active || bytes < 8000) {
        chunks = [];
        bytes = 0;
        quiet = 0;
        active = false;
        return;
      }
      const audio = wav(chunks);
      chunks = [];
      bytes = 0;
      quiet = 0;
      active = false;
      chain = chain
        .then(async () => {
          if (closed) return;
          let binary = '';
          for (const b of audio) binary += String.fromCharCode(b);
          const result = await this.transcribe(btoa(binary), abort.signal);
          const parsed = z.object({ text: z.string() }).parse(result);
          if (!closed && parsed.text.trim())
            options?.onUtterance?.(parsed.text.trim());
        })
        .catch(() => {
          if (!closed)
            options?.onFatalError?.(
              new Error('Speech could not be transcribed. Please reconnect.'),
            );
        });
    };
    return {
      feed(data: ArrayBuffer) {
        if (closed) return;
        const samples = new Int16Array(data);
        let energy = 0;
        for (const v of samples) energy += (v / 32768) ** 2;
        const speech = Math.sqrt(energy / Math.max(1, samples.length)) > 0.012;
        if (speech && !active) {
          active = true;
          options?.onSpeechStart?.();
        }
        if (!active) return;
        const copy = new Uint8Array(data.slice(0));
        chunks.push(copy);
        bytes += copy.length;
        quiet = speech ? 0 : quiet + samples.length / 16;
        if (quiet >= 1000 || bytes >= 40 * 32000) finish();
      },
      close() {
        closed = true;
        chunks = [];
        abort.abort();
      },
    };
  }
}
