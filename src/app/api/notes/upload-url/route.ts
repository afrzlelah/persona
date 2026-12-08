import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]), extension: z.enum(["jpg", "png", "webp", "heic", "heif"]) });

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { mimeType, extension } = schema.parse(await request.json());
    const path = `${user.id}/${randomUUID()}.${extension}`;
    const { data, error } = await createSupabaseAdminClient().storage.from("study-notes").createSignedUploadUrl(path);
    if (error) throw error;
    return NextResponse.json({ path, token: data.token, mimeType });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Foto tidak dapat disiapkan." }, { status });
  }
}
