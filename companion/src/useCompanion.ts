import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import type { JournalState, Media, Message, Thread } from './types';
import { CloudVoice as Voice } from './cloud-voice';
export type View = 'talk' | 'journal' | 'memory' | 'world';
export function useCompanion() {
  const [state, setState] = useState<JournalState>();
  const [locked, setLocked] = useState(false);
  const [key, setKey] = useState('');
  const [view, setView] = useState<View>(
    location.pathname === '/world' ? 'world' : 'talk',
  );
  const [threadId, setThreadId] = useState(() => {
    try {
      return sessionStorage.getItem('vl-thread') || '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('vl-thread', threadId);
    } catch {}
  }, [threadId]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attachments, setAttachments] = useState<Media[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<
    'off' | 'connecting' | 'listening' | 'speaking'
  >('off');
  const [voiceMessages, setVoiceMessages] = useState<Message[]>([]);
  const [muted, setMuted] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [memory, setMemory] = useState('');
  const voice = useRef<Voice | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const t = state?.threads.find((t) => t.id === threadId);
  const activeVoice = voiceStatus !== 'off';
  async function refresh() {
    const s = await api<JournalState>('state');
    setState(s);
    setLocked(false);
    return s;
  }
  async function unlock(value = key) {
    try {
      setBusy(true);
      setError('');
      await api('unlock', { key: value });
      history.replaceState(null, '', location.pathname);
      await refresh();
    } catch (e) {
      showError(e);
      setLocked(true);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const fragment = new URLSearchParams(location.hash.slice(1)).get('key');
    if (fragment) void unlock(fragment);
    else
      refresh().catch((e) => {
        if (e instanceof ApiError && e.status === 401) setLocked(true);
        else showError(e);
      });
    return () => {
      void voice.current?.stop();
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [t?.messages.length, voiceMessages.length, busy]);
  useEffect(() => {
    if (!state?.imageJob || state.imageJob.status === 'failed') return;
    const timer = setInterval(() => {
      void refresh().catch(showError);
    }, 3000);
    return () => clearInterval(timer);
  }, [state?.imageJob?.status]);
  function showError(e: unknown) {
    setError(e instanceof Error ? e.message : 'Please try again.');
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      return true;
    } catch (e) {
      showError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function ensureThread() {
    if (t) return t;
    const n = await api<Thread>('thread', {});
    setThreadId(n.id);
    await refresh();
    return n;
  }
  async function newThread() {
    if (activeVoice) await stopVoice();
    setThreadId('');
    setInput('');
    setVoiceMessages([]);
    setAttachments([]);
    setView('talk');
    setStoryOpen(false);
  }
  async function send() {
    if ((!input.trim() && !attachments.length) || busy || activeVoice) return;
    await run(async () => {
      const thread = await ensureThread();
      const text = input;
      const mediaIds = attachments.map((a) => a.id);
      const id = crypto.randomUUID();
      setState((s) =>
        s
          ? {
              ...s,
              threads: s.threads.map((t) =>
                t.id === thread.id
                  ? {
                      ...t,
                      messages: [
                        ...t.messages,
                        {
                          id,
                          role: 'user',
                          text,
                          mediaIds,
                          at: new Date().toISOString(),
                        },
                      ],
                    }
                  : t,
              ),
            }
          : s,
      );
      setInput('');
      setAttachments([]);
      try {
        await api('chat', {
          threadId: thread.id,
          text,
          mediaIds,
          id,
        });
      } finally {
        await refresh();
      }
    });
  }
  async function startVoice() {
    if (busy) return;
    setError('');
    try {
      const thread = await ensureThread();
      setVoiceMessages([]);
      const v = new Voice(thread.id, {
        status: setVoiceStatus,
        transcript: setVoiceMessages,
        error: setError,
      });
      voice.current = v;
      await v.start();
    } catch (e) {
      showError(e);
    }
  }
  async function stopVoice() {
    await voice.current?.stop();
    voice.current = undefined;
    setVoiceMessages([]);
    setMuted(false);
    await refresh().catch(showError);
  }
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    await run(async () => {
      const uploaded: Media[] = [];
      for (const file of Array.from(files).slice(0, 4 - attachments.length)) {
        if (file.size > 12_000_000)
          throw new Error('Choose a file smaller than 12 MB.');
        const r = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': file.type,
            'X-File-Name': encodeURIComponent(file.name),
          },
          body: file,
        });
        const data = (await r.json()) as Media & { error?: string };
        if (!r.ok) throw new Error(data.error);
        uploaded.push(data);
      }
      setAttachments((a) => [...a, ...uploaded]);
      await refresh();
    });
  }
  const messages = [
    ...(t?.messages.filter((m) => !voiceMessages.some((v) => v.id === m.id)) ||
      []),
    ...voiceMessages,
  ];
  const date = new Date().toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
  });

  return {
    state,
    setState,
    locked,
    setLocked,
    key,
    setKey,
    view,
    setView,
    threadId,
    setThreadId,
    input,
    setInput,
    busy,
    error,
    setError,
    attachments,
    setAttachments,
    voiceStatus,
    voiceMessages,
    muted,
    setMuted,
    storyOpen,
    setStoryOpen,
    menu,
    setMenu,
    memory,
    setMemory,
    voice,
    fileInput,
    end,
    t,
    activeVoice,
    refresh,
    unlock,
    showError,
    run,
    ensureThread,
    newThread,
    send,
    startVoice,
    stopVoice,
    upload,
    messages,
    date,
  };
}
export type Companion = ReturnType<typeof useCompanion>;

export type ReadyCompanion = Companion & { state: JournalState };
