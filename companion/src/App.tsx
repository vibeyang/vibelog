import { ArrowUpRight, LockKeyhole, Sparkles } from 'lucide-react';
import { useCompanion } from './useCompanion';
import { World } from './World';
import { Navigation } from './Navigation';
import { Conversation } from './Conversation';
import { StoryWorkspace } from './StoryWorkspace';
import { Collections } from './Collections';
export function App() {
  const c = useCompanion();
  if (c.view === 'world')
    return (
      <World
        back={() => {
          history.replaceState(null, '', '/');
          c.setView('talk');
        }}
      />
    );
  if (c.locked)
    return (
      <div className="gate">
        <a className="wordmark" href="/">
          vibe<span>log</span>
          <i />
        </a>
        <div className="gate-orb" />
        <h1>Your little universe.</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void c.unlock();
          }}
        >
          <input
            aria-label="Preview access code"
            type="password"
            value={c.key}
            onChange={(e) => c.setKey(e.target.value)}
            placeholder="Access code"
            autoComplete="current-password"
          />
          <button
            className="icon primary"
            aria-label="Open private preview"
            disabled={c.busy || !c.key}
          >
            <ArrowUpRight size={22} />
          </button>
        </form>
        {c.error && <p role="alert">{c.error}</p>}
        <span className="gate-label">
          <LockKeyhole size={12} />
          Private preview
        </span>
      </div>
    );
  if (!c.state)
    return (
      <div className="loading">
        <span className="spinner" />
      </div>
    );
  const ready = { ...c, state: c.state };
  return (
    <div className="app-shell">
      <Navigation c={ready} />
      <main className={`workspace ${c.view !== 'talk' ? 'collection' : ''}`}>
        <header className="workspace-header">
          <span className="date">
            {c.date}
            <span className="private-status">
              <LockKeyhole size={11} />
              Private
            </span>
          </span>
          <div className="row">
            {c.view === 'talk' && (
              <button
                className="icon mobile-story-toggle"
                aria-label="Open story preview"
                onClick={() => c.setStoryOpen(true)}
              >
                <Sparkles size={17} />
              </button>
            )}
            <button
              className="world-link"
              onClick={() => {
                history.replaceState(null, '', '/world');
                c.setView('world');
              }}
            >
              My world
              <ArrowUpRight size={15} />
            </button>
          </div>
        </header>
        {c.view === 'talk' ? (
          <div className="talk-layout">
            <Conversation c={ready} />
            <StoryWorkspace c={ready} />
          </div>
        ) : (
          <Collections c={ready} />
        )}
      </main>
    </div>
  );
}
