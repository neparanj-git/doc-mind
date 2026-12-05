import { NextResponse } from "next/server";
import { linkDocumentsToConversation, retrieveContext } from "@/lib/documents";
import { addExchange, createConversation, titleFromQuestion } from "@/lib/conversations";
import { answerWithSources } from "@/lib/grounding";
import { answerFromContext } from "@/lib/groq";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const body = await request.json();
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const documentIds: string[] = Array.isArray(body?.documentIds) ? [...new Set<string>(body.documentIds)] : [];
    const attachmentIds = Array.isArray(body?.attachmentIds)
      ? [...new Set<string>([...documentIds, ...body.attachmentIds])]
      : documentIds;
    let conversationId = typeof body?.conversationId === "string" ? body.conversationId : null;

    if (!question || question.length > 4000) {
      return NextResponse.json({ error: "Enter a question of up to 4,000 characters." }, { status: 400 });
    }

    if (!documentIds.length) {
      return NextResponse.json({ error: "Attach a PDF before asking a question." }, { status: 400 });
    }

    if (attachmentIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
        (conversationId && !UUID.test(conversationId))) {
      return NextResponse.json({ error: "Invalid PDF or chat selection." }, { status: 400 });
    }

    const { data: documents, error: documentsError } = await supabase
      .from("documents")
      .select("id, name, conversation_id")
      .eq("user_id", user.id)
      .in("id", attachmentIds);
    if (documentsError) throw new Error(documentsError.message);
    if (documents.length !== attachmentIds.length ||
        documents.some((doc) => doc.conversation_id && doc.conversation_id !== conversationId)) {
      return NextResponse.json({ error: "One or more PDFs are unavailable in this chat." }, { status: 404 });
    }

    if (conversationId) {
      const { data: conversation, error } = await supabase.from("conversations")
        .select("id").eq("id", conversationId).eq("user_id", user.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!conversation) {
        return NextResponse.json({ error: "Chat not found." }, { status: 404 });
      }
    }

    const context = await retrieveContext(supabase, user.id, question, documentIds);
    const result = await answerFromContext(question, context);
    if (!result) {
      return NextResponse.json(
        { error: "DocMind couldn’t verify an answer right now. Please try again." },
        { status: 503 }
      );
    }

    if (!conversationId) {
      const title = documents.find(({ id }) => id === documentIds[0])?.name || titleFromQuestion(question);
      conversationId = await createConversation(supabase, user.id, title);
    }

    await linkDocumentsToConversation(supabase, user.id, attachmentIds, conversationId);
    await addExchange(
      supabase, user.id, conversationId, question, answerWithSources(result.answer, result.evidence)
    );

    return NextResponse.json({
      ...result,
      sources: [...new Set(result.evidence.map(({ source }) => source))],
      conversationId,
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Chat failed." },
      { status: 500 }
    );
  }
}
