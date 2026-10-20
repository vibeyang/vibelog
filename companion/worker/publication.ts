import type { PublicStory, Story, Media } from '../src/types';
import { HttpError } from './security';
export function publicSnapshot(
  story: Story,
  expectedRevision: number,
  publishedAt = new Date().toISOString(),
  media: Media[] = [],
): PublicStory {
  if (story.revision !== expectedRevision)
    throw new HttpError(
      'The story changed. Review it again before publishing.',
      409,
    );
  const { id, title, excerpt, paragraphs, tags, mediaIds, at, revision } =
    story;
  return structuredClone({
    id,
    title,
    excerpt,
    paragraphs,
    tags,
    mediaIds,
    at,
    revision,
    publishedAt,
    media: media
      .filter((m) => mediaIds.includes(m.id))
      .map(({ id, type, generated }) => ({ id, type, generated })),
  });
}
