# PDF AI Chatbot (DocMind)

Next.js PDF chatbot with Supabase auth, Supabase Postgres + pgvector document retrieval, persisted chat history, and Groq-powered answers.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create the database tables. In your Supabase project, open the SQL Editor and run
   `supabase/migration.sql`. This enables `pgvector`, creates `documents`,
   `document_chunks`, `conversations`, and `chat_messages`, and adds Row Level
   Security so each user can only ever see their own uploads/chats.

3. Create `.env.local` in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.1-8b-instant
GEMINI_API_KEY=your_gemini_api_key
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
```

4. Start the app:

```bash
npm run dev
```

## How storage works now

- Auth is handled by Supabase Auth (email/password), wired up in
  `app/(auth)/login` and `app/(auth)/signup`, and enforced by `middleware.ts`.
- Uploaded PDFs are parsed, chunked, and saved to the `documents` and
  `document_chunks` tables in Postgres with Gemini embeddings for pgvector
  semantic search (see `lib/documents.ts`) — nothing is written to disk or to
  JSON files anymore.
- Normal questions retrieve the most semantically similar chunks via the
  `match_document_chunks` RPC. Summary-style questions use ordered document
  chunks so the model can produce a broader document summary instead of only
  answering from one nearest snippet.
- Chat history is persisted too: every chat is a row in `conversations`
  (titled after the first attached PDF, or a snippet of the first question
  if no PDF is attached), and every message is a row in `chat_messages`
  (see `lib/conversations.ts`). The sidebar's "Recent" list, "New chat",
  and clicking into a past chat are all backed by these tables — refreshing
  the page no longer loses your chats.
- API routes (`app/api/upload`, `app/api/documents`, `app/api/chat`,
  `app/api/conversations`) read the logged-in user from the request's
  Supabase session (`lib/supabase-server.ts`) and every query is scoped to
  that user, both in application code and via Postgres Row Level Security.
