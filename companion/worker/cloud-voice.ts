import { PhraseTranscriber } from './phrase-transcriber';
import { Agent, type Connection } from 'agents';
import {
  withVoice,
  WorkersAITTS,
  type VoiceTurnContext,
} from '@cloudflare/voice';
import type { Thread } from '../src/types';
const Base = withVoice(Agent, { maxMessageCount: 200 });
export class VibeVoice extends Base<Env> {
  transcriber = new PhraseTranscriber((audio, signal) =>
    this.env.AI.run(
      '@cf/openai/whisper-large-v3-turbo',
      {
        audio,
        task: 'transcribe',
        vad_filter: true,
        condition_on_previous_text: false,
      },
      { signal },
    ),
  );
  tts = new WorkersAITTS(this.env.AI);
  private scope() {
    const at = this.name.indexOf('__');
    return { owner: this.name.slice(0, at), threadId: this.name.slice(at + 2) };
  }
  async beforeCallStart() {
    const { owner } = this.scope();
    const journal = this.env.JOURNAL.getByName(owner);
    const result = await journal.fetch(
      new Request('https://internal/api/voice/allow', {
        method: 'POST',
        body: '{}',
      }),
    );
    return result.ok;
  }
  async onCallStart(connection: Connection) {
    await this.schedule(600, 'endConnection', { id: connection.id });
  }
  endConnection({ id }: { id: string }) {
    for (const c of this.getConnections())
      if (c.id === id) this.forceEndCall(c);
  }
  async onTurn(transcript: string, turn: VoiceTurnContext) {
    const { owner, threadId } = this.scope();
    const journal = this.env.JOURNAL.getByName(owner);
    const result = await journal.fetch(
      new Request('https://internal/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          threadId,
          text: transcript,
          id: crypto.randomUUID(),
          source: 'voice',
        }),
        signal: turn.signal,
      }),
    );
    if (!result.ok)
      throw new Error('The companion could not respond. Your words are saved.');
    const thread = await result.json<Thread>();
    return thread.messages.at(-1)?.text || '';
  }
}
