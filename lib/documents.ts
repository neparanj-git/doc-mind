import type { SupabaseClient } from "@supabase/supabase-js";
import "pdf-parse/worker";
import { PDFParse } from "pdf-parse";
import { embedText, embedTexts, embeddingsConfigured } from "@/lib/embeddings";
import { isSummaryQuestion, selectPassages, textWindows, type ChunkRow } from "@/lib/grounding";

export type StoredDocument = {
  id: string;
  name: string;
  size: number;
  pages: number;
  uploadedAt: string;
};

function normalizeText(text: string) {
  return text
    // Postgres text/JSON columns reject raw null bytes and most other C0
    // control characters ("unsupported Unicode escape sequence" / 22P05).
    // pdf-parse frequently emits these for PDFs with odd embedded fonts or
    // form fields, so strip them before the text ever reaches the database.
    // Keep \n and \t since normalizeText/chunking rely on them.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function sanitizeFileName(name: string) {
  return name.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, "").trim() || "document.pdf";
}

/**
 * Lists the signed-in user's uploaded documents.
 * RLS on `documents` already restricts rows to `user_id = auth.uid()`,
 * but we filter explicitly too for clarity and defense in depth.
 */
export async function listDocuments(supabase: SupabaseClient, userId: string, conversationId?: string) {
  let query = supabase
    .from("documents")
    .select("id, name, size, pages, uploaded_at")
    .eq("user_id", userId)
    .order("uploaded_at", { ascending: false });

  if (conversationId) query = query.eq("conversation_id", conversationId);
  const { data, error } = await query;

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
  const parser = new PDFParse({ data: new Uint8Array(await file.arrayBuffer()) });
  const parsed = await parser.getText().finally(() => parser.destroy());
  const chunks = textWindows(normalizeText(parsed.pages.map(({ text }) => text).join("\n\n")));

  if (!chunks.length) {
    throw new Error("No readable text was found in this PDF.");
  }

  let embeddings: number[][] = [];
  if (embeddingsConfigured()) {
    try {
      embeddings = await embedTexts(chunks);
    } catch {
      console.warn("Document embeddings unavailable. The PDF remains searchable by text.");
    }
  }

  const { data: documentRow, error: documentError } = await supabase
    .from("documents")
    .insert({
      user_id: userId,
      name: sanitizeFileName(file.name),
      size: file.size,
      pages: parsed.total,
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
    embedding: embeddings[index] ?? null,
  }));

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

async function loadChunks(supabase: SupabaseClient, userId: string, documentIds: string[]) {
  const chunks: ChunkRow[] = [];
  const pageSize = 200;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("document_chunks")
      .select("id, document_id, document_name, chunk_index, content")
      .eq("user_id", userId)
      .in("document_id", documentIds)
      .order("document_id")
      .order("chunk_index")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);

    const page = (data ?? []) as ChunkRow[];
    chunks.push(...page);
    if (page.length < pageSize) return chunks;
  }
}

async function semanticChunkIds(
  supabase: SupabaseClient, userId: string, question: string, documentIds: string[]
): Promise<string[]> {
  if (!embeddingsConfigured() || isSummaryQuestion(question)) return [];

  try {
    const embedding = await embedText(question);
    const { data, error } = await supabase.rpc("match_document_chunks", {
      query_embedding: embedding,
      match_user_id: userId,
      match_document_ids: documentIds,
      match_count: 8,
      match_threshold: 0.18,
    });
    if (error) throw new Error(error.message);
    return ((data ?? []) as ChunkRow[]).map(({ id }) => id);
  } catch {
    console.warn("Semantic retrieval unavailable. Using document text.");
    return [];
  }
}

export async function retrieveContext(
  supabase: SupabaseClient, userId: string, question: string, documentIds: string[]
) {
  if (!documentIds.length) return [];

  const chunks = await loadChunks(supabase, userId, documentIds);
  const size = chunks.reduce((total, chunk) => total + chunk.content.length + chunk.document_name.length + 64, 0);
  const semanticIds = size > 10_000
    ? await semanticChunkIds(supabase, userId, question, documentIds)
    : [];

  return selectPassages(chunks, question, semanticIds);
}
