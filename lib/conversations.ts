import type { SupabaseClient } from "@supabase/supabase-js";

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type ChatMessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

/** Lists the signed-in user's chats for the sidebar, most recently active first. */
export async function listConversations(
  supabase: SupabaseClient,
  userId: string
): Promise<ConversationSummary[]> {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, title, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at,
  }));
}

/** Fetches a single conversation's messages, in order, verifying ownership. */
export async function getConversationMessages(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string
): Promise<ChatMessageRow[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, role, content")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as ChatMessageRow[];
}

/**
 * Creates a new conversation. Title defaults to the first attached
 * document's name (so the sidebar reads like "resume-2.pdf"), falling back
 * to a trimmed snippet of the first question if no document is attached.
 */
export async function createConversation(
  supabase: SupabaseClient,
  userId: string,
  title: string
): Promise<string> {
  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: userId, title })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Could not start a new chat.");
  }

  return data.id as string;
}

/** Appends a message to a conversation and bumps its updated_at for sidebar ordering. */
export async function addMessage(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
  role: "user" | "assistant",
  content: string
) {
  const { error: insertError } = await supabase.from("chat_messages").insert({
    conversation_id: conversationId,
    user_id: userId,
    role,
    content,
  });

  if (insertError) {
    throw new Error(insertError.message);
  }

  const { error: touchError } = await supabase
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId)
    .eq("user_id", userId);

  if (touchError) {
    throw new Error(touchError.message);
  }
}

export function titleFromQuestion(question: string) {
  const trimmed = question.trim().replace(/\s+/g, " ");
  return trimmed.length > 48 ? `${trimmed.slice(0, 48)}...` : trimmed || "New chat";
}

export async function deleteConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string
) {
  // Deleting documents cascades to their document_chunks automatically
  // (document_chunks.document_id references documents(id) on delete cascade).
  const { error: documentsError } = await supabase
    .from("documents")
    .delete()
    .eq("user_id", userId)
    .eq("conversation_id", conversationId);

  if (documentsError) {
    throw new Error(documentsError.message);
  }

  const { error: messagesError } = await supabase
    .from("chat_messages")
    .delete()
    .eq("user_id", userId)
    .eq("conversation_id", conversationId);

  if (messagesError) {
    throw new Error(messagesError.message);
  }

  const { error: conversationError } = await supabase
    .from("conversations")
    .delete()
    .eq("user_id", userId)
    .eq("id", conversationId);

  if (conversationError) {
    throw new Error(conversationError.message);
  }
}