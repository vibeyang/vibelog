import { VoiceClient } from '@cloudflare/voice/client';
import type { Message } from './types';
import { api } from './api';
type Events = {
  status: (value: 'connecting' | 'listening' | 'speaking' | 'off') => void;
  transcript: (messages: Message[]) => void;
  error: (text: string) => void;
};
export class CloudVoice {
  private client?: VoiceClient;
  private ended = false;
  private started = false;
  constructor(
    private threadId: string,
    private events: Events,
  ) {}
  async start() {
    this.events.status('connecting');
    try {
      const { name } = await api<{ name: string }>('voice/config', {
        threadId: this.threadId,
      });
      if (this.ended) return;
      const client = (this.client = new VoiceClient({
        agent: 'VibeVoice',
        name,
      }));
      client.addEventListener('statuschange', (status) => {
        if (this.ended || (status === 'idle' && !this.started)) return;
        if (status !== 'idle') this.started = true;
        this.events.status(
          status === 'idle'
            ? 'off'
            : status === 'speaking'
              ? 'speaking'
              : 'listening',
        );
      });
      client.addEventListener('error', (error) => {
        if (error) this.events.error(error);
      });
      client.addEventListener('connectionchange', (connected) => {
        if (!connected && !this.ended) this.events.status('off');
      });
      client.addEventListener('transcriptchange', () => {
        // The server saves each complete turn to the canonical journal.
        // Fetch that same representation so speech never creates duplicate messages.
        void api<import('./types').JournalState>('state')
          .then((s) =>
            this.events.transcript(
              s.threads.find((t) => t.id === this.threadId)?.messages || [],
            ),
          )
          .catch(() => {});
      });
      client.connect();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Voice connection timed out.')),
          15000,
        );
        client.addEventListener('connectionchange', (connected) => {
          if (connected) {
            clearTimeout(timer);
            resolve();
          }
        });
      });
      if (!this.ended) await client.startCall();
    } catch (e) {
      this.events.error(
        e instanceof Error ? e.message : 'Voice could not start.',
      );
      await this.stop();
    }
  }
  async stop() {
    this.ended = true;
    this.client?.endCall();
    this.client?.disconnect();
    this.events.status('off');
  }
  mute(value: boolean) {
    if (this.client && this.client.isMuted !== value) this.client.toggleMute();
  }
}
