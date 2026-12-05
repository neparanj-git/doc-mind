import { NextResponse } from "next/server";
import { deleteConversation, getConversationMessages } from "@/lib/conversations";
import { listDocuments } from "@/lib/documents";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const { id } = await params;
    const [messages, documents] = await Promise.all([
      getConversationMessages(supabase, user.id, id),
      listDocuments(supabase, user.id, id),
    ]);

    return NextResponse.json({ messages, documents });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Could not load this chat." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const { id } = await params;
    await deleteConversation(supabase, user.id, id);

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Could not delete this chat." },
      { status: 500 }
    );
  }
}
