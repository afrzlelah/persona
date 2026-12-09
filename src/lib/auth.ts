import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const getAllowedUser = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return null;
  const { data } = await supabase.from("allowed_emails").select("email").eq("email", user.email.toLowerCase()).maybeSingle();
  return data ? user : null;
});

export async function requireAllowedUser() {
  const user = await getAllowedUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}

export async function requireAllowedPage() {
  const user = await getAllowedUser();
  if (!user) redirect("/login");
  return user;
}
