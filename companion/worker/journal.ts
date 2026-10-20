import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import {
  freshState,
  type JournalState,
  type PublicStory,
  type Thread,
} from '../src/types';
import { bounded, HttpError, json } from './security';
import {
  completion,
  compose,
  context,
  draftSchema,
  conversationMessages,
} from './model';
import { publicSnapshot } from './publication';

const idSchema = z.string().uuid();
export class Journal extends DurableObject<Env> {
  private state!: JournalState;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.state =
        (await ctx.storage.get<JournalState>('state')) || freshState();
    });
  }
  private async save() {
    await this.ctx.storage.put('state', this.state);
  }
  private thread(id: string) {
    const t = this.state.threads.find((t) => t.id === id);
    if (!t) throw new HttpError('Conversation not found.', 404);
    return t;
  }
  private async quota(kind: 'calls' | 'images' | 'voice', max: number) {
    const day = new Date().toISOString().slice(0, 10);
    if (this.state.daily?.day !== day)
      this.state.daily = { day, calls: 0, images: 0, voice: 0 };
    if (this.state.daily[kind] >= max)
      throw new HttpError(
        'Today’s preview allowance is used. Your journal is saved.',
        429,
      );
    this.state.daily[kind]++;
    await this.save();
  }
  async fetch(request: Request): Promise<Response> {
    try {
      return await this.route(request);
    } catch (e) {
      console.error(
        JSON.stringify({
          event: 'journal_error',
          type: e instanceof Error ? e.name : 'unknown',
          issues:
            e instanceof z.ZodError
              ? e.issues.map((i) => ({
                  path: i.path,
                  code: i.code,
                  message: i.message,
                }))
              : undefined,
          message:
            e instanceof Error && e.name !== 'ZodError'
              ? e.message.slice(0, 250)
              : 'Invalid provider or request shape',
        }),
      );
      return json(
        {
          error:
            e instanceof HttpError
              ? e.message
              : 'Something went wrong. Your saved journal is safe.',
        },
        e instanceof HttpError ? e.status : 500,
      );
    }
  }
  private async route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/internal/public') {
      const stories = this.state.threads.flatMap((t) =>
        t.story?.published ? [t.story.published] : [],
      );
      const id = url.searchParams.get('id');
      return json(id ? stories.find((s) => s.id === id) || null : stories);
    }
    if (path === '/api/state') return json(this.state);
    if (path === '/api/export')
      return new Response(JSON.stringify(this.state, null, 2), {
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': 'attachment; filename="vibelog-journal.json"',
          'Cache-Control': 'no-store',
        },
      });
    if (path === '/api/thread' && request.method === 'POST') {
      await bounded(request, 1000);
      const thread: Thread = {
        id: crypto.randomUUID(),
        title: 'Untitled moment',
        at: new Date().toISOString(),
        messages: [],
      };
      this.state.threads.unshift(thread);
      await this.save();
      return json(thread);
    }
    const body = JSON.parse(await bounded(request, 120_000));
    if (path === '/api/voice/allow') {
      await this.quota('voice', 12);
      return json({ allowed: true });
    }
    if (path === '/api/voice/config') {
      const { threadId } = z.object({ threadId: idSchema }).parse(body);
      this.thread(threadId);
      return json({ threadId });
    }
    if (path === '/api/chat') return this.chat(body);
    if (path === '/api/compose') {
      const { threadId } = z.object({ threadId: idSchema }).parse(body);
      const thread = this.thread(threadId);
      await this.quota('calls', 200);
      const result = await compose(this.env, thread);
      const old = thread.story;
      thread.story = {
        ...result,
        id: old?.id || crypto.randomUUID(),
        mediaIds: old?.mediaIds || [
          ...new Set(thread.messages.flatMap((m) => m.mediaIds || [])),
        ],
        at: old?.at || new Date().toISOString(),
        revision: (old?.revision || 0) + 1,
        published: old?.published,
      };
      await this.save();
      return json(thread.story);
    }
    if (path === '/api/story') {
      const { threadId, title, paragraphs } = draftSchema
        .pick({ title: true, paragraphs: true })
        .extend({ threadId: idSchema })
        .parse(body);
      const t = this.thread(threadId);
      if (!t.story) throw new HttpError('Create a story first.');
      Object.assign(t.story, {
        title,
        paragraphs,
        excerpt: paragraphs[0].slice(0, 240),
        revision: t.story.revision + 1,
      });
      await this.save();
      return json(t.story);
    }
    if (path === '/api/publish') {
      const { threadId, revision, publish } = z
        .object({
          threadId: idSchema,
          revision: z.number().int(),
          publish: z.boolean(),
        })
        .parse(body);
      const s = this.thread(threadId).story;
      if (!s || s.revision !== revision)
        throw new HttpError(
          'The story changed. Review it again before publishing.',
          409,
        );
      if (publish)
        s.published = publicSnapshot(
          s,
          revision,
          new Date().toISOString(),
          this.state.media,
        );
      else delete s.published;
      await this.save();
      return json(s);
    }
    if (path === '/api/memory') {
      const { text, id } = z
        .object({
          text: z.string().trim().min(1).max(1000).optional(),
          id: idSchema.optional(),
        })
        .parse(body);
      if (id)
        this.state.memories = this.state.memories.filter((m) => m.id !== id);
      else if (text) {
        if (this.state.memories.length >= 100)
          throw new HttpError(
            'Your memory notebook is full. Remove an older note first.',
          );
        this.state.memories.push({
          id: crypto.randomUUID(),
          text,
          at: new Date().toISOString(),
        });
      }
      await this.save();
      return json(this.state.memories);
    }
    if (path === '/api/media/register') {
      const media = z
        .object({
          id: idSchema,
          name: z.string().max(180),
          type: z.enum([
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif',
            'video/mp4',
            'video/webm',
            'audio/mpeg',
            'audio/mp4',
            'audio/wav',
            'audio/webm',
          ]),
        })
        .parse(body);
      this.state.media.push(media);
      await this.save();
      return json(media);
    }
    if (path === '/api/image') {
      const { threadId } = z.object({ threadId: idSchema }).parse(body);
      const t = this.thread(threadId);
      if (!t.story) throw new HttpError('Create a story first.');
      if (this.state.imageJob && this.state.imageJob.status !== 'failed')
        throw new HttpError('An image is already on its way.', 409);
      await this.quota('images', 10);
      this.state.imageJob = { threadId, status: 'queued', attempts: 0 };
      await this.save();
      await this.schedule();
      return json(this.state.imageJob);
    }
    throw new HttpError('Not found.', 404);
  }
  private nameThread(t: Thread) {
    if (t.title === 'Untitled moment')
      t.title = (
        t.messages.find((m) => m.role === 'user')?.text || t.title
      ).slice(0, 60);
  }
  private async chat(value: unknown) {
    const { threadId, text, id, mediaIds } = z
      .object({
        threadId: idSchema,
        text: z.string().trim().max(12000),
        id: idSchema,
        mediaIds: z.array(idSchema).max(4).default([]),
      })
      .parse(value);
    if (!text && !mediaIds.length)
      throw new HttpError('Add a thought or a photo.');
    const t = this.thread(threadId);
    if (t.messages.some((m) => m.id === `${id}-reply`)) return json(t);
    for (const mid of mediaIds)
      if (!this.state.media.some((m) => m.id === mid))
        throw new HttpError('Attachment not found.');
    await this.quota('calls', 200);
    if (!t.messages.some((m) => m.id === id))
      t.messages.push({
        id,
        role: 'user',
        text: text || 'I’m sharing this moment.',
        mediaIds,
        at: new Date().toISOString(),
      });
    this.nameThread(t);
    await this.save();
    const messages = await conversationMessages(this.env, this.state, t);
    const reply = await completion(
      this.env,
      context(this.state.memories),
      messages,
    );
    if (!t.messages.some((m) => m.id === `${id}-reply`))
      t.messages.push({
        id: `${id}-reply`,
        role: 'assistant',
        text: reply,
        at: new Date().toISOString(),
      });
    await this.save();
    return json(t);
  }
  private async schedule() {
    if (this.state.imageJob && this.state.imageJob.status !== 'failed')
      await this.ctx.storage.setAlarm(Date.now() + 1000);
  }
  async alarm() {
    const job = this.state.imageJob;
    if (!job || job.status === 'failed') return;
    if (job.attempts >= 2) {
      job.status = 'failed';
      job.error = 'Image generation interrupted. Try again.';
      await this.save();
      return;
    }
    job.status = 'working';
    job.attempts++;
    await this.save();
    try {
      await this.generateImage(job.threadId);
      delete this.state.imageJob;
    } catch {
      job.status = 'failed';
      job.error = 'The image could not be created. Your story is saved.';
    }
    await this.save();
  }
  private async generateImage(threadId: string) {
    const t = this.thread(threadId);
    if (!t.story) throw new Error('Missing story');
    const prompt = `A quiet, beautiful editorial illustration. No text or logos. Symbolic, not documentary. Warm cinematic light, restrained colors, natural texture. ${t.story.title} ${t.story.paragraphs.join(' ').slice(0, 1500)}`;
    const data = await this.env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
      prompt,
      steps: 4,
    });
    const id = crypto.randomUUID();
    const str = atob(data.image!);
    const bytes = Uint8Array.from(str, (c) => c.charCodeAt(0));
    await this.env.MEDIA.put(id, bytes, {
      httpMetadata: { contentType: 'image/jpeg' },
    });
    this.state.media.push({
      id,
      name: 'Illustration',
      type: 'image/jpeg',
      generated: true,
    });
    t.story.mediaIds = [id, ...t.story.mediaIds];
    t.story.revision++;
  }
}
