import { NextResponse } from "next/server";
import { listConversations } from "@/lib/conversations";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const conversations = await listConversations(supabase, user.id);

    return NextResponse.json({ conversations });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Could not load chats." },
      { status: 500 }
    );
  }
}
