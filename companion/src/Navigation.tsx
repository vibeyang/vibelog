import {
  Plus,
  AudioLines,
  BookOpen,
  Brain,
  MoreHorizontal,
  Download,
  ArrowUpRight,
} from 'lucide-react';
import { api } from './api';
import type { ReadyCompanion } from './useCompanion';
export function Navigation({ c }: { c: ReadyCompanion }) {
  const {
    state,
    setLocked,
    key,
    view,
    setView,
    threadId,
    setThreadId,
    menu,
    setMenu,
    memory,
    activeVoice,
    run,
    newThread,
    stopVoice,
  } = c;
  return (
    <aside className="rail">
      <a
        className="wordmark"
        href="/"
        onClick={(e) => {
          e.preventDefault();
          void newThread();
        }}
      >
        vibe<span>log</span>
        <i />
      </a>
      <button
        className="new-moment"
        title="New conversation"
        onClick={() => void newThread()}
      >
        <Plus size={16} />
        <span>New moment</span>
      </button>
      <nav>
        <button
          aria-label="Now"
          className={view === 'talk' ? 'selected' : ''}
          onClick={() => setView('talk')}
        >
          <AudioLines size={18} />
          <span>Now</span>
        </button>
        <button
          aria-label="Journal"
          className={view === 'journal' ? 'selected' : ''}
          onClick={() => setView('journal')}
        >
          <BookOpen size={18} />
          <span>Journal</span>
          {state.threads.length > 0 && <small>{state.threads.length}</small>}
        </button>
        <button
          aria-label="Memory"
          className={view === 'memory' ? 'selected' : ''}
          onClick={() => setView('memory')}
        >
          <Brain size={18} />
          <span>Memory</span>
        </button>
      </nav>
      <div className="rail-history">
        {state.threads.slice(0, 6).map((thread) => (
          <button
            className={thread.id === threadId ? 'current' : ''}
            key={thread.id}
            onClick={() => {
              if (activeVoice) return;
              setThreadId(thread.id);
              setView('talk');
            }}
            title={thread.title}
          >
            {thread.title}
          </button>
        ))}
      </div>
      <div className="rail-bottom">
        <div className="avatar">Y</div>
        <span>Your space</span>
        <button
          className="icon"
          aria-label="More options"
          onClick={() => setMenu(!menu)}
        >
          <MoreHorizontal size={18} />
        </button>
        {menu && (
          <div className="menu">
            <a href="/api/export" download>
              <Download size={15} />
              Export journal
            </a>
            <a
              href="https://www.vibelog.io/@vibeyang"
              target="_blank"
              rel="noreferrer"
            >
              <ArrowUpRight size={15} />
              Original archive
            </a>
            <button
              onClick={() =>
                void run(async () => {
                  await stopVoice();
                  await api('logout', {});
                  setLocked(true);
                })
              }
            >
              Lock
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
