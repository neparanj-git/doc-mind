import type { SupabaseClient } from "@supabase/supabase-js";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { embedText, embedTexts, embeddingsConfigured } from "@/lib/embeddings";

export type StoredDocument = {
  id: string;
  name: string;
  size: number;
  pages: number;
  uploadedAt: string;
};

type ChunkRow = {
  id: string;
  document_id: string;
  document_name: string;
  content: string;
  chunk_index?: number;
};

function normalizeText(text: string) {
  return text
    // Postgres text/JSON columns reject raw null bytes and most other C0
    // control characters ("unsupported Unicode escape sequence" / 22P05).
    // pdf-parse frequently emits these for PDFs with odd embedded fonts or
    // form fields, so strip them before the text ever reaches the database.
    // Keep \n and \t since normalizeText/chunking rely on them.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, "")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function sanitizeFileName(name: string) {
  return name.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, "").trim() || "document.pdf";
}

function chunkText(text: string) {
  const normalized = normalizeText(text);
  const paragraphs = normalized.split(/\n\s*\n/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph;

    if (next.length > 1800 && current.length > 250) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = next;
    }
  }

  if (current.trim()) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Lists the signed-in user's uploaded documents.
 * RLS on `documents` already restricts rows to `user_id = auth.uid()`,
 * but we filter explicitly too for clarity and defense in depth.
 */
export async function listDocuments(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("documents")
    .select("id, name, size, pages, uploaded_at")
    .eq("user_id", userId)
    .order("uploaded_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(
    (row): StoredDocument => ({
      id: row.id,
      name: row.name,
      size: row.size,
      pages: row.pages,
      uploadedAt: row.uploaded_at,
    })
  );
}

/**
 * Parses a PDF, splits it into chunks, and stores the document + chunks in Supabase.
 */
export async function savePdf(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  conversationId?: string | null
) {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const parsed = await pdfParse(buffer);

  const chunks = chunkText(parsed.text);

  if (!chunks.length) {
    throw new Error("No readable text was found in this PDF.");
  }

  const { data: documentRow, error: documentError } = await supabase
    .from("documents")
    .insert({
      user_id: userId,
      name: sanitizeFileName(file.name),
      size: file.size,
      pages: parsed.numpages || 0,
      conversation_id: conversationId || null,
    })
    .select("id, name, size, pages, uploaded_at")
    .single();

  if (documentError || !documentRow) {
    throw new Error(documentError?.message || "Could not save document.");
  }

  const chunkRows = chunks.map((content, index) => ({
    document_id: documentRow.id,
    user_id: userId,
    document_name: documentRow.name as string,
    chunk_index: index,
    content,
    embedding: null as number[] | null,
  }));

  const embeddings = await embedTexts(chunks);

  embeddings.forEach((embedding, index) => {
    chunkRows[index].embedding = embedding;
  });

  const { error: chunksError } = await supabase
    .from("document_chunks")
    .insert(chunkRows);

  if (chunksError) {
    // Roll back the document row so we don't leave an orphaned document with no text.
    await supabase.from("documents").delete().eq("id", documentRow.id);
    throw new Error(chunksError.message);
  }

  const document: StoredDocument = {
    id: documentRow.id,
    name: documentRow.name,
    size: documentRow.size,
    pages: documentRow.pages,
    uploadedAt: documentRow.uploaded_at,
  };

  return {
    document,
    chunks: chunkRows.length,
  };
}

/**
 * Attaches documents (uploaded before a conversation existed yet, e.g. in a
 * fresh "New chat") to the conversation they ended up being asked about.
 * Only touches documents that aren't already linked elsewhere.
 */
export async function linkDocumentsToConversation(
  supabase: SupabaseClient,
  userId: string,
  documentIds: string[],
  conversationId: string
) {
  if (!documentIds.length) return;

  const { error } = await supabase
    .from("documents")
    .update({ conversation_id: conversationId })
    .eq("user_id", userId)
    .is("conversation_id", null)
    .in("id", documentIds);

  if (error) {
    throw new Error(error.message);
  }
}

function isSummaryQuestion(question: string) {
  const normalized = question.toLowerCase();

  return (
    normalized.includes("summar") ||
    normalized.includes("overview") ||
    normalized.includes("brief") ||
    normalized.includes("what is this document about") ||
    normalized.includes("tell me about this document")
  );
}

// Keeps a summary request's context comfortably under Groq's free-tier
// tokens-per-minute limit (roughly 4 chars/token), leaving headroom for the
// system prompt, question, and completion tokens.
const SUMMARY_CONTEXT_BUDGET_CHARS = 7000;
const SUMMARY_CHUNK_LIMIT = 18;

async function retrieveOrderedContext(
  supabase: SupabaseClient,
  userId: string,
  documentIds?: string[]
) {
  let query = supabase
    .from("document_chunks")
    .select("id, document_id, document_name, chunk_index, content")
    .eq("user_id", userId)
    .order("document_name", { ascending: true })
    .order("chunk_index", { ascending: true })
    .limit(SUMMARY_CHUNK_LIMIT);

  if (documentIds?.length) {
    query = query.in("document_id", documentIds);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  const chunks = (data ?? []) as ChunkRow[];

  // Spread the character budget across every chunk instead of always
  // capping each one at the same size, so a full-document summary still
  // gets a slice of every part of the document rather than losing the tail.
  const perChunkChars = chunks.length
    ? Math.max(300, Math.floor(SUMMARY_CONTEXT_BUDGET_CHARS / chunks.length))
    : SUMMARY_CONTEXT_BUDGET_CHARS;

  return formatContext(chunks, Math.min(perChunkChars, 1400));
}

function formatContext(chunks: ChunkRow[], maxChars: number) {
  return chunks
    .map(
      (chunk) =>
        `[${chunk.document_name} | chunk ${Number(chunk.chunk_index ?? 0) + 1}]\n${chunk.content
          .slice(0, maxChars)
          .trim()}`
    )
    .join("\n\n---\n\n");
}

/**
 * Fetches the signed-in user's chunks (optionally scoped to specific document ids)
 * using pgvector semantic similarity. Summary-style questions use ordered
 * document context instead of nearest-neighbor snippets.
 */
export async function retrieveContext(
  supabase: SupabaseClient,
  userId: string,
  question: string,
  documentIds?: string[]
) {
  if (isSummaryQuestion(question)) {
    return retrieveOrderedContext(supabase, userId, documentIds);
  }

  if (!embeddingsConfigured()) {
    throw new Error("GEMINI_API_KEY is required for semantic PDF retrieval.");
  }

  const queryEmbedding = await embedText(question);

  const { data, error } = await supabase.rpc("match_document_chunks", {
    query_embedding: queryEmbedding,
    match_user_id: userId,
    match_document_ids: documentIds?.length ? documentIds : null,
    match_count: 8,
    match_threshold: 0.18,
  });

  if (error) {
    throw new Error(error.message);
  }

  // Cap total size as a safety net in case several large chunks come back;
  // similarity ordering means later (less relevant) chunks get dropped first.
  return capContext(formatContext((data ?? []) as ChunkRow[], 1400), 9000);
}

function capContext(context: string, maxChars: number) {
  if (context.length <= maxChars) {
    return context;
  }

  const sections = context.split("\n\n---\n\n");
  let result = "";

  for (const section of sections) {
    const next = result ? `${result}\n\n---\n\n${section}` : section;
    if (next.length > maxChars) break;
    result = next;
  }

  return result || context.slice(0, maxChars);
}

function likelyPersonName(line: string) {
  const cleaned = line.trim();

  if (!cleaned || cleaned.length > 60 || cleaned.includes("@") || /\d/.test(cleaned)) {
    return null;
  }

  const words = cleaned.split(/\s+/);

  if (words.length < 2 || words.length > 4) {
    return null;
  }

  if (words.every((word) => /^[A-Z][A-Z.'-]+$/.test(word))) {
    return cleaned;
  }

  if (words.every((word) => /^[A-Z][a-z.'-]+$/.test(word))) {
    return cleaned;
  }

  return null;
}

function plainContext(context: string) {
  return context.replace(/\[[^\]]+\]\n/g, "").trim();
}

function extractSection(context: string, heading: string, nextHeadings: string[]) {
  const text = plainContext(context);
  const headingIndex = text.toLowerCase().indexOf(heading.toLowerCase());

  if (headingIndex === -1) {
    return null;
  }

  const afterHeading = text.slice(headingIndex + heading.length).trim();
  const nextIndexes = nextHeadings
    .map((nextHeading) => afterHeading.toLowerCase().indexOf(nextHeading.toLowerCase()))
    .filter((index) => index >= 0);
  const endIndex = nextIndexes.length ? Math.min(...nextIndexes) : afterHeading.length;

  return afterHeading.slice(0, endIndex).trim();
}

function cleanAnswer(text: string) {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function fallbackAnswer(context: string, question = "") {
  if (!context.trim()) {
    return "Not found in pdf.";
  }

  const normalizedQuestion = question.toLowerCase();
  const asksForName =
    normalizedQuestion.includes("name of") ||
    normalizedQuestion.includes("applicant name") ||
    normalizedQuestion.includes("candidate name") ||
    normalizedQuestion.includes("what is her name") ||
    normalizedQuestion.includes("what is his name") ||
    normalizedQuestion.includes("who is the applicant") ||
    normalizedQuestion.includes("who is the candidate");

  const asksForSkills =
    normalizedQuestion.includes("technical skill") ||
    normalizedQuestion.includes("skills") ||
    normalizedQuestion.includes("technologies");

  const asksForYear =
    normalizedQuestion.includes("which year") ||
    normalizedQuestion.includes("what year") ||
    normalizedQuestion.includes("current year");

  if (asksForSkills) {
    const skills = extractSection(context, "TECHNICAL SKILLS", [
      "CORE COMPETENCIES",
      "ADDITIONAL INFORMATION",
      "PROJECTS",
      "EDUCATION",
      "PROFESSIONAL EXPERIENCE",
    ]);

    if (skills) {
      return cleanAnswer(skills);
    }
  }

  if (asksForYear) {
    const yearMatch = plainContext(context).match(/\b(first|second|third|fourth|final)[-\s]?year\b/i);

    if (yearMatch) {
      return `${yearMatch[0].replace(/\s+/, "-")} student.`;
    }
  }

  if (asksForName) {
    const headerName = plainContext(context)
      .split(/\n+/)
      .map((line) => likelyPersonName(line))
      .find(Boolean);

    if (headerName) {
      return headerName;
    }
  }

  const excerpt = firstMeaningfulExcerpt(context);

  return excerpt || "Not found in pdf.";
}

/**
 * Used only when Groq is unavailable. PDF text extraction inserts line
 * breaks at arbitrary points (not sentence/paragraph boundaries), so picking
 * a raw "line" can cut a sentence off halfway through. This collapses
 * whitespace first, then trims to a full sentence where possible.
 */
function firstMeaningfulExcerpt(context: string, maxChars = 600) {
  const text = plainContext(context).replace(/\s+/g, " ").trim();

  if (!text) {
    return null;
  }

  if (text.length <= maxChars) {
    return text;
  }

  const truncated = text.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    truncated.lastIndexOf(". "),
    truncated.lastIndexOf("! "),
    truncated.lastIndexOf("? ")
  );

  if (lastSentenceEnd > 120) {
    return truncated.slice(0, lastSentenceEnd + 1);
  }

  return `${truncated.trimEnd()}…`;
}