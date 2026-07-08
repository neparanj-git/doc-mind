import { NextResponse } from "next/server";
import { fallbackAnswer, linkDocumentsToConversation, retrieveContext } from "@/lib/documents";
import {
  addMessage,
  createConversation,
  titleFromQuestion,
} from "@/lib/conversations";
import { answerFromContext } from "@/lib/groq";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const body = await request.json();
    const question = String(body?.question || "").trim();
    const documentIds = Array.isArray(body?.documentIds) ? body.documentIds : [];
    let conversationId = typeof body?.conversationId === "string" ? body.conversationId : null;

    if (!question) {
      return NextResponse.json({ error: "Question is required." }, { status: 400 });
    }

    // Lazily create the conversation on the first message of a new chat,
    // so "New chat" doesn't clutter the sidebar until something is actually asked.
    if (!conversationId) {
      let title = titleFromQuestion(question);

      if (documentIds.length) {
        const { data: firstDoc } = await supabase
          .from("documents")
          .select("name")
          .eq("user_id", user.id)
          .eq("id", documentIds[0])
          .maybeSingle();

        if (firstDoc?.name) {
          title = firstDoc.name;
        }
      }

      conversationId = await createConversation(supabase, user.id, title);
    }

    // Attach any documents that were uploaded but not yet tied to a chat
    // (e.g. uploaded in a fresh "New chat" before the first message) so
    // deleting this conversation later also cleans up its documents.
    if (documentIds.length) {
      await linkDocumentsToConversation(supabase, user.id, documentIds, conversationId);
    }

    await addMessage(supabase, user.id, conversationId, "user", question);

    const context = await retrieveContext(supabase, user.id, question, documentIds);

    if (!context) {
      const answer = "Please upload a PDF first.";
      await addMessage(supabase, user.id, conversationId, "assistant", answer);
      return NextResponse.json({ answer, sources: [], conversationId });
    }

    const modelAnswer = await answerFromContext(question, context);
    const sources = Array.from(
      new Set(
        context
          .split("\n\n---\n\n")
          .map((source) => source.match(/^\[([^\]]+)\]/)?.[1])
          .filter((source): source is string => Boolean(source))
      )
    );

    const answer = modelAnswer || fallbackAnswer(context, question);
    await addMessage(supabase, user.id, conversationId, "assistant", answer);

    return NextResponse.json({
      answer,
      sources,
      conversationId,
      usedModel: Boolean(modelAnswer),
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Chat failed." },
      { status: 500 }
    );
  }
}