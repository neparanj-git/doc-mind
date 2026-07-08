import { NextResponse } from "next/server";
import { savePdf } from "@/lib/documents";
import { getAuthedUser } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthedUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const formData = await request.formData();
    const files = formData
      .getAll("files")
      .filter((item): item is File => item instanceof File);
    const conversationIdField = formData.get("conversationId");
    const conversationId =
      typeof conversationIdField === "string" && conversationIdField
        ? conversationIdField
        : null;

    if (!files.length) {
      return NextResponse.json({ error: "No PDF files uploaded." }, { status: 400 });
    }

    const uploaded = [];

    for (const file of files) {
      if (file.type !== "application/pdf") {
        return NextResponse.json(
          { error: `${file.name} is not a PDF.` },
          { status: 400 }
        );
      }

      uploaded.push(await savePdf(supabase, user.id, file, conversationId));
    }

    return NextResponse.json({ uploaded });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Upload failed." },
      { status: 500 }
    );
  }
}