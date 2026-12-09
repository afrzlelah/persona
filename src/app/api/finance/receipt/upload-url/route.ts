import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]), extension: z.enum(["jpg", "jpeg", "png", "webp", "heic", "heif"]), size: z.number().int().positive().max(20 * 1024 * 1024) });

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { mimeType, extension } = schema.parse(await request.json());
    const path = `${user.id}/pending/${randomUUID()}.${extension}`;
    const { data, error } = await createSupabaseAdminClient().storage.from("finance-receipts").createSignedUploadUrl(path);
    if (error) throw error;
    return NextResponse.json({ path, token: data.token, mimeType });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Unggahan struk belum dapat disiapkan.") }, { status });
  }
}
