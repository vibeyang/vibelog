export type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  mediaIds?: string[];
  source?: 'voice';
};
export type Memory = { id: string; text: string; at: string };
export type Media = {
  id: string;
  name: string;
  type: string;
  generated?: boolean;
};
export type Story = {
  id: string;
  title: string;
  excerpt: string;
  paragraphs: string[];
  tags: string[];
  mediaIds: string[];
  at: string;
  revision: number;
  published?: PublicStory;
};
export type PublicStory = Pick<
  Story,
  'id' | 'title' | 'excerpt' | 'paragraphs' | 'tags' | 'mediaIds' | 'at'
> & {
  publishedAt: string;
  revision: number;
  media?: Pick<Media, 'id' | 'type' | 'generated'>[];
};
export type Thread = {
  id: string;
  title: string;
  at: string;
  messages: Message[];
  story?: Story;
};
export type JournalState = {
  threads: Thread[];
  memories: Memory[];
  media: Media[];
  imageJob?: {
    threadId: string;
    status: 'queued' | 'working' | 'failed';
    error?: string;
    attempts: number;
  };
  voice?: { id: string; threadId: string; expires: number };
  daily?: { day: string; calls: number; images: number; voice: number };
};
export const freshState = (): JournalState => ({
  threads: [],
  memories: [],
  media: [],
});
