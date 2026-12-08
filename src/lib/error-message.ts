import "server-only";

/** Supabase client errors are not always native Error instances. Keep only safe diagnostics. */
export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (!error || typeof error !== "object") return fallback;
  const value = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
  const message = typeof value.message === "string" ? value.message.trim() : "";
  const code = typeof value.code === "string" ? value.code.trim() : "";
  const details = typeof value.details === "string" ? value.details.trim() : "";
  const hint = typeof value.hint === "string" ? value.hint.trim() : "";
  const explanation = [message || fallback, code ? `kode ${code}` : "", details, hint ? `petunjuk: ${hint}` : ""].filter(Boolean).join(" · ");
  return explanation;
}
