import {
  ArrowUpRight,
  Check,
  Copy,
  ImagePlus,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Story, Media } from './types';
type Props = {
  story?: Story;
  media: Media[];
  busy: boolean;
  imageBusy: boolean;
  onCompose: () => void;
  onSave: (title: string, paragraphs: string[]) => Promise<boolean>;
  onImage: () => void;
  onPublish: (publish: boolean) => void;
  canCompose: boolean;
};
export function StoryPanel(p: Props) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!editing) {
      setTitle(p.story?.title || '');
      setBody(p.story?.paragraphs.join('\n\n') || '');
    }
  }, [p.story, editing]);
  const s = p.story;
  const cover = s?.mediaIds
    .map((id) => p.media.find((m) => m.id === id))
    .find((m) => m?.type.startsWith('image/'));
  return (
    <aside
      className={`story-panel ${s ? 'has-story' : ''}`}
      aria-label="Story preview"
    >
      <div className="panel-heading">
        <span>Story</span>
        <span className="subtle">
          {s?.published
            ? s.published.revision === s.revision
              ? 'Published'
              : 'Unpublished edits'
            : 'Private draft'}
        </span>
      </div>
      {s ? (
        <>
          <div className="story-paper">
            {cover && (
              <figure>
                <img src={`/api/media/${cover.id}`} alt={cover.name} />
                {cover.generated && <figcaption>AI illustration</figcaption>}
              </figure>
            )}
            {editing ? (
              <div className="story-editor">
                <input
                  aria-label="Story title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={140}
                />
                <textarea
                  aria-label="Story body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <div className="row">
                  <button
                    className="small primary"
                    disabled={p.busy || !title.trim() || !body.trim()}
                    onClick={async () => {
                      const saved = await p.onSave(
                        title,
                        body.split(/\n\s*\n/).filter(Boolean),
                      );
                      if (saved) setEditing(false);
                    }}
                  >
                    <Check size={16} />
                    Save
                  </button>
                  <button
                    className="icon"
                    aria-label="Cancel editing"
                    onClick={() => setEditing(false)}
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2>{s.title}</h2>
                {s.paragraphs.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </>
            )}
          </div>
          {!editing && (
            <div className="story-actions">
              <div className="row">
                <button
                  className="icon"
                  title="Edit story"
                  aria-label="Edit story"
                  onClick={() => setEditing(true)}
                >
                  <Pencil size={17} />
                </button>
                <button
                  className="icon"
                  title="Create an illustration"
                  aria-label="Create an illustration"
                  disabled={p.imageBusy || p.busy}
                  onClick={p.onImage}
                >
                  {p.imageBusy ? (
                    <span className="spinner" />
                  ) : (
                    <ImagePlus size={18} />
                  )}
                </button>
                <button
                  className="icon"
                  title="Copy story"
                  aria-label="Copy story"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      `${s.title}\n\n${s.paragraphs.join('\n\n')}`,
                    );
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check size={17} /> : <Copy size={17} />}
                </button>
              </div>
              <button
                className="small primary"
                disabled={p.busy}
                onClick={() => p.onPublish(!s.published)}
              >
                {s.published ? 'Unpublish' : 'Publish'}
                <ArrowUpRight size={15} />
              </button>
            </div>
          )}
          {s.published && (
            <a
              className="published-link"
              href={`/story/${s.id}`}
              target="_blank"
              rel="noreferrer"
            >
              Open published story <ArrowUpRight size={13} />
            </a>
          )}
          {s.published && s.published.revision !== s.revision && (
            <button
              className="small"
              onClick={() => p.onPublish(true)}
              disabled={p.busy}
            >
              Publish changes
            </button>
          )}
        </>
      ) : (
        <div className="story-empty">
          <div className="paper-illustration">
            <div className="paper-sun" />
            <div className="paper-hill hill-back" />
            <div className="paper-hill" />
          </div>
          <h2>Something worth keeping.</h2>
          <button
            className="small"
            onClick={p.onCompose}
            disabled={!p.canCompose || p.busy}
          >
            <Sparkles size={15} />
            Shape a story
          </button>
        </div>
      )}
      {s && !editing && (
        <button className="reshape" disabled={p.busy} onClick={p.onCompose}>
          <Sparkles size={13} />
          Reshape
        </button>
      )}
    </aside>
  );
}
