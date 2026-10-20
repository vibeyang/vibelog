import { ArrowUpRight, Plus, X } from 'lucide-react';
import { api } from './api';
import type { ReadyCompanion } from './useCompanion';
export function Collections({ c }: { c: ReadyCompanion }) {
  const {
    state,
    key,
    view,
    setView,
    setThreadId,
    input,
    busy,
    muted,
    memory,
    setMemory,
    refresh,
    run,
    messages,
  } = c;
  return (
    <>
      {view === 'journal' ? (
        <section className="collection-body">
          <span className="eyebrow">Your moments</span>
          <h1>Journal.</h1>
          <div className="journal-list">
            {state.threads.map((thread) => (
              <button
                key={thread.id}
                onClick={() => {
                  setThreadId(thread.id);
                  setView('talk');
                }}
              >
                <div>
                  <time>
                    {new Date(thread.at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </time>
                  <h2>{thread.story?.title || thread.title}</h2>
                  <p>{thread.messages.find((m) => m.role === 'user')?.text}</p>
                </div>
                <ArrowUpRight size={18} />
              </button>
            ))}
            {!state.threads.length && (
              <p className="muted">Your first moment is waiting.</p>
            )}
          </div>
        </section>
      ) : (
        <section className="collection-body">
          <span className="eyebrow">What matters</span>
          <h1>Memory.</h1>
          <form
            className="memory-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api('memory', { text: memory });
                setMemory('');
                await refresh();
              });
            }}
          >
            <input
              aria-label="Memory to save"
              placeholder="Something to remember…"
              value={memory}
              maxLength={1000}
              onChange={(e) => setMemory(e.target.value)}
            />
            <button
              className="icon"
              aria-label="Save memory"
              disabled={busy || !memory.trim()}
            >
              <Plus size={20} />
            </button>
          </form>
          <div className="memory-list">
            {state.memories.map((m) => (
              <article key={m.id}>
                <p>{m.text}</p>
                <button
                  className="icon"
                  aria-label="Forget memory"
                  onClick={() =>
                    void run(async () => {
                      await api('memory', { id: m.id });
                      await refresh();
                    })
                  }
                >
                  <X size={15} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
