# Vibe Log companion preview

A separate React/Vite + Cloudflare Workers application inside the existing Vibe Log repository. The legacy Next.js application, database, account system, URLs, and content are not migrated by this preview.

## Design

Keep the interface super minimal: self-explanatory controls, almost no explanatory text, quiet spacing, and the story itself as the main content. Details stay tucked away.

## Run and verify

```sh
npm ci
npm run types
npm run check
npm test
npm run build
npm run worker:dev
```

Use the shared `cf-wrangler` wrapper for deployment. `npm run dev` provides Vite HMR with the Worker on port 3241. Local Workers AI calls use the remote AI binding.

## Runtime

- One signed owner workspace per Durable Object. The public preview is founder-only; it is not a multi-user authentication system.
- An unguessable invitation code is exchanged for an HttpOnly, Secure, SameSite=Strict cookie. The invite may be supplied as a URL fragment, which is removed after exchange. `SESSION_SECRET` and `PREVIEW_ACCESS_HASH` are Worker secrets.
- Private conversation, explicit memory, and draft story data live in the Journal Durable Object. Media live in a private R2 bucket.
- Public stories are immutable allowlisted snapshots of a reviewed draft revision. Editing a draft does not modify the published version. Unpublish removes public retrieval and media access. Public routes use no-store caching.
- Text, story composition, and image understanding use Workers AI Llama 4 Scout. Illustration uses Flux Schnell through a persisted alarm job. Generated illustrations are labeled in the editor.
- The Agents SDK carries voice audio over a same-origin authenticated WebSocket. A bounded PCM phrase buffer sends spoken turns to Workers AI Whisper; the same canonical chat handler saves the transcript and reply. Deepgram Aura produces spoken audio. No microphone data are written to R2; the journal retains text.
- Partner streaming STT was tested but failed at runtime, so it is not the active transport. This first voice implementation is phrase-based, not GPT-Live parity. Microphone/audio hardware quality requires real-device testing.
- Calls are capped at 10 minutes. Preview allowances are 200 model requests, 10 images, and 12 voice starts per UTC day. Explicit saved memories are included in future conversations.

## Scope boundaries

The preview supports conversation, remembered notes, image attachments, private drafts, illustration, editing, and publication to its own `/world` and `/story/:id` routes. The legacy archive is linked. Video/audio files can be retained as attachments, but are not automatically analyzed. Video generation, original-account migration, visitor Q&A, tool ingestion, and distribution connectors remain later phases. Do not route the production domain here without migration and review.

## Tests

Unit tests cover session signatures, origin rejection, request size limits, publication projections, revision conflicts, HTML escaping, model output validation, and silence-safe audio segmentation. `scripts/smoke.mjs` exercises real model calls and privacy boundaries in a separate signed QA workspace. `scripts/voice-smoke.mjs` sends authored synthetic PCM and verifies speech recognition, a saved response, and returned audio bytes. These scripts expect secure local fixtures under `/tmp`; they never use the founder journal as test data.

## Follow-up work

1. Replace the founder preview invitation with existing Supabase account authentication.
2. Import or read legacy public stories without exposing private rows; retain canonical URLs.
3. Add visitor conversations grounded only in published story snapshots.
4. Add durable video/audio analysis and generation, then deliberate distribution connectors.
5. Paginate journal storage and add versioned memory/source management before general multi-user release.
