import { NextResponse } from "next/server";
import { listDocuments } from "@/lib/documents";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const documents = await listDocuments(supabase, user.id);

    return NextResponse.json({ documents });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Could not load documents." },
      { status: 500 }
    );
  }
}
