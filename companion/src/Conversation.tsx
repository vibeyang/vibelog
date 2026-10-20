import { AudioLines, Brain } from 'lucide-react';
import { api } from './api';
import type { ReadyCompanion } from './useCompanion';
import { Composer } from './Composer';
export function Conversation({ c }: { c: ReadyCompanion }) {
  const {
    state,
    key,
    busy,
    voiceStatus,
    memory,
    voice,
    end,
    activeVoice,
    refresh,
    run,
    startVoice,
    stopVoice,
    messages,
  } = c;
  return (
    <section
      className={`conversation ${messages.length ? 'started' : ''}`}
      aria-label="Conversation"
    >
      {!messages.length && (
        <div className="welcome">
          <span className="eyebrow">A moment for you</span>
          <h1>
            What’s on
            <br />
            <em>your mind?</em>
          </h1>
          <button
            className={`voice-orb ${activeVoice ? 'active' : ''}`}
            onClick={() => void (activeVoice ? stopVoice() : startVoice())}
            disabled={busy || voiceStatus === 'connecting'}
            aria-label={
              activeVoice
                ? 'End voice conversation'
                : 'Start voice conversation'
            }
          >
            <span className="orb-core" />
            <span className="orb-ring" />
            {voiceStatus === 'connecting' ? (
              <span className="spinner" />
            ) : (
              <AudioLines size={34} strokeWidth={1.3} />
            )}
          </button>
          <button
            className="talk-label"
            disabled={busy}
            onClick={() => void (activeVoice ? stopVoice() : startVoice())}
          >
            {activeVoice
              ? voiceStatus === 'connecting'
                ? 'Connecting…'
                : 'Listening'
              : 'Talk'}
          </button>
        </div>
      )}
      {messages.length > 0 && (
        <div className="messages">
          {messages.map((m) => (
            <article className={`message ${m.role}`} key={m.id}>
              <span className="speaker">
                {m.role === 'user' ? 'You' : 'Vibe'}
              </span>
              <div>
                {m.text.split('\n').map((text, i) => (
                  <p key={i}>{text}</p>
                ))}
                {m.mediaIds?.map((id) => {
                  const media = state.media.find((x) => x.id === id);
                  return media?.type.startsWith('image/') ? (
                    <img
                      className="message-image"
                      key={id}
                      src={`/api/media/${id}`}
                      alt={media.name}
                    />
                  ) : (
                    <a
                      key={id}
                      href={`/api/media/${id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {media?.name || 'Attachment'}
                    </a>
                  );
                })}
              </div>
              {m.role === 'user' && (
                <button
                  className="icon remember"
                  aria-label="Remember this"
                  title="Remember this"
                  onClick={() =>
                    void run(async () => {
                      await api('memory', {
                        text: m.text.slice(0, 1000),
                      });
                      await refresh();
                    })
                  }
                >
                  <Brain size={14} />
                </button>
              )}
            </article>
          ))}
          {busy && (
            <span className="thinking">
              <i />
              <i />
              <i />
            </span>
          )}
          <div ref={end} />
        </div>
      )}
      <Composer c={c} />
    </section>
  );
}
