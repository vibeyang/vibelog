import { Mic, MicOff, Paperclip, X, Plus, ArrowUp } from 'lucide-react';
import { api } from './api';
import type { ReadyCompanion } from './useCompanion';
export function Composer({ c }: { c: ReadyCompanion }) {
  const {
    key,
    input,
    setInput,
    busy,
    error,
    setError,
    attachments,
    setAttachments,
    voiceStatus,
    muted,
    setMuted,
    voice,
    fileInput,
    activeVoice,
    send,
    startVoice,
    stopVoice,
    upload,
    messages,
  } = c;
  return (
    <div className="composer-wrap">
      {activeVoice && messages.length > 0 && (
        <div className="voice-bar">
          <span className="live-dot" />
          {voiceStatus === 'connecting'
            ? 'Connecting…'
            : voiceStatus === 'speaking'
              ? 'Speaking'
              : 'Listening'}
          <button
            className="icon"
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            onClick={() => {
              voice.current?.mute(!muted);
              setMuted(!muted);
            }}
          >
            {muted ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <button className="small" onClick={() => void stopVoice()}>
            End
          </button>
        </div>
      )}
      {attachments.length > 0 && (
        <div className="attachments">
          {attachments.map((a) => (
            <span key={a.id}>
              {a.type.startsWith('image/') ? (
                <img src={`/api/media/${a.id}`} alt="" />
              ) : (
                <Paperclip size={13} />
              )}
              <span>{a.name}</span>
              <button
                aria-label={`Remove ${a.name}`}
                onClick={() =>
                  setAttachments((x) => x.filter((v) => v.id !== a.id))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button
            className="icon"
            aria-label="Dismiss message"
            onClick={() => setError('')}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <button
          type="button"
          className="icon"
          aria-label="Add photo or file"
          title="Add photo or file"
          disabled={busy || activeVoice}
          onClick={() => fileInput.current?.click()}
        >
          <Plus size={21} />
        </button>
        <textarea
          aria-label="Your message"
          placeholder="Or write a little…"
          value={input}
          rows={1}
          disabled={activeVoice}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        {input.trim() || attachments.length ? (
          <button
            className="send"
            aria-label="Send message"
            disabled={busy || activeVoice}
          >
            <ArrowUp size={18} />
          </button>
        ) : (
          <button
            type="button"
            className="icon"
            aria-label={
              activeVoice
                ? 'End voice conversation'
                : 'Start voice conversation'
            }
            disabled={busy}
            onClick={() => void (activeVoice ? stopVoice() : startVoice())}
          >
            {activeVoice ? <MicOff size={19} /> : <Mic size={19} />}
          </button>
        )}
      </form>
      <input
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/webm"
        hidden
        ref={fileInput}
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
