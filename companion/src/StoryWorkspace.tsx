import { ChevronLeft } from 'lucide-react';
import { api } from './api';
import type { ReadyCompanion } from './useCompanion';
import { StoryPanel } from './StoryPanel';
export function StoryWorkspace({ c }: { c: ReadyCompanion }) {
  const {
    state,
    threadId,
    busy,
    error,
    storyOpen,
    setStoryOpen,
    t,
    activeVoice,
    refresh,
    run,
    messages,
  } = c;
  return (
    <div className={`story-container ${storyOpen ? 'open' : ''}`}>
      <button
        className="icon story-close"
        aria-label="Close story preview"
        onClick={() => setStoryOpen(false)}
      >
        <ChevronLeft size={20} />
      </button>
      <StoryPanel
        story={t?.story}
        media={state.media}
        busy={busy || activeVoice}
        imageBusy={!!state.imageJob && state.imageJob.status !== 'failed'}
        canCompose={messages.some((m) => m.role === 'user')}
        onCompose={() =>
          void run(async () => {
            if (!t) return;
            await api('compose', { threadId: t.id });
            await refresh();
          })
        }
        onSave={(title, paragraphs) =>
          run(async () => {
            await api('story', { threadId, title, paragraphs });
            await refresh();
          })
        }
        onImage={() =>
          void run(async () => {
            await api('image', { threadId });
            await refresh();
          })
        }
        onPublish={(publish) =>
          void run(async () => {
            await api('publish', {
              threadId,
              revision: t?.story?.revision,
              publish,
            });
            await refresh();
          })
        }
      />
      {state.imageJob?.status === 'failed' && (
        <p className="image-error">{state.imageJob.error}</p>
      )}
    </div>
  );
}
