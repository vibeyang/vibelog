import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from './api';
import type { PublicStory } from './types';
export function World({ back }: { back: () => void }) {
  const [stories, setStories] = useState<PublicStory[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api<PublicStory[]>('public')
      .then(setStories)
      .catch(() => setError('Stories could not load. Please refresh.'));
  }, []);
  return (
    <main className="world">
      <header>
        <button
          className="icon"
          aria-label="Back to conversation"
          onClick={back}
        >
          <ArrowLeft size={20} />
        </button>
        <a className="wordmark" href="/">
          vibe<span>log</span>
          <i />
        </a>
        <a
          className="small archive-link"
          href="https://www.vibelog.io/@vibeyang"
          target="_blank"
          rel="noreferrer"
        >
          Earlier chapters
          <ArrowUpRight size={15} />
        </a>
      </header>
      <div className="world-title">
        <span className="eyebrow">A life, unfolding</span>
        <h1>My world.</h1>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="world-grid">
        {stories.map((s, i) => (
          <a
            className={`world-card card-${i % 3}`}
            href={`/story/${s.id}`}
            key={s.id}
          >
            {s.media?.find((m) => m.type.startsWith('image/'))?.id ||
            (!s.media ? s.mediaIds[0] : undefined) ? (
              <img
                src={`/media/${s.id}/${s.media?.find((m) => m.type.startsWith('image/'))?.id || (!s.media ? s.mediaIds[0] : undefined)}`}
                alt=""
              />
            ) : (
              <div className="world-art">
                <span />
              </div>
            )}
            <div>
              <time>
                {new Date(s.publishedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </time>
              <h2>{s.title}</h2>
              <p>{s.excerpt}</p>
              <ArrowUpRight size={18} />
            </div>
          </a>
        ))}
      </div>
      {!stories.length && !error && (
        <div className="world-empty">
          <div className="small-sun" />
          <p>The first chapter is yours.</p>
        </div>
      )}
    </main>
  );
}
