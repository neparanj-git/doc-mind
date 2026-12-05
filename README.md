# PDF AI Chatbot (DocMind)

Next.js PDF chatbot with Supabase auth, Supabase Postgres + pgvector document retrieval, persisted chat history, and Groq-powered answers.

## Setup

1. Use Node.js 22.6 or newer and install dependencies:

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
GROQ_MODEL=openai/gpt-oss-20b
# Optional semantic retrieval for larger PDFs
GEMINI_API_KEY=your_gemini_api_key
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
```

4. Start the app:

```bash
npm run dev
```

## Document answers and storage

- Auth is handled by Supabase Auth (email/password), wired up in
  `app/(auth)/login` and `app/(auth)/signup`, and enforced by `middleware.ts`.
- Uploaded PDFs need readable text. PDF text is saved in overlapping passages so labels
  and the values beneath them can be retrieved together. Re-upload a PDF if an older
  upload stored incorrect or incomplete text.
- Each question searches only the PDFs selected in that chat. Short PDFs fit in context.
  Longer PDFs use keyword and optional Gemini semantic retrieval. Summaries sample across
  longer documents.
- Groq proposes an answer and exact quotes. DocMind checks the quotes against the retrieved
  text, then asks Groq to verify that they support the answer. An unsupported answer returns
  exactly `NOT FOUND IN DOCUMENT`. A provider failure shows a retry message.
- Chats and quoted sources are saved in history. Reopening a chat restores its attached PDFs.
- API routes (`app/api/upload`, `app/api/documents`, `app/api/chat`,
  `app/api/conversations`) read the logged-in user from the request's
  Supabase session (`lib/supabase-server.ts`) and every query is scoped to
  that user, both in application code and via Postgres Row Level Security.


Run `npm test` for the local grounding regression tests.

## Measuring answer quality

Build a held-out set of real, representative PDFs with expected answers and supporting
passages. Include answerable and unanswerable questions, student names versus project
titles or supervisors, tables, multi-page lists, and questions about unselected PDFs.
Run the questions through the normal upload and chat flow using your deployed model.
Count an answerable case as correct only when the answer is complete and its sources
directly support it. Count an unanswerable case as correct only when the response is
exactly `NOT FOUND IN DOCUMENT`. Report both group scores and the overall percentage
before judging the 95% target.
