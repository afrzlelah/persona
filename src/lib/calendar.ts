import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto";
import { jakartaToday } from "@/lib/dates.mjs";

export type ReminderRule = { label: string; daysBefore?: number; at?: string; minutesBefore?: number };
export type ReminderRules = Record<"rapat_acara" | "tugas_kuliah" | "lomba_deadline", ReminderRule[]>;

export const DEFAULT_REMINDERS: ReminderRules = {
  rapat_acara: [
    { label: "H-1 malam", daysBefore: 1, at: "19:00" },
    { label: "1 jam sebelum", minutesBefore: 60 },
  ],
  tugas_kuliah: [
    { label: "H-3", daysBefore: 3, at: "08:00" },
    { label: "H-1", daysBefore: 1, at: "19:00" },
    { label: "Pagi hari-H", daysBefore: 0, at: "08:00" },
  ],
  lomba_deadline: [
    { label: "H-7", daysBefore: 7, at: "08:00" },
    { label: "H-3", daysBefore: 3, at: "08:00" },
    { label: "H-1", daysBefore: 1, at: "19:00" },
  ],
};

function jakartaDateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00+07:00`);
}

function formatJakartaDateTime(date: Date) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(date).replace(" ", "T");
  return `${local}+07:00`;
}

export function reminderMinutes(start: Date, date: string, rules: ReminderRule[]) {
  const results: { method: "popup"; minutes: number; label: string; scheduledAt: Date; clamped: boolean; late: boolean }[] = [];
  for (const rule of rules.slice(0, 5)) {
    const scheduledAt = rule.minutesBefore !== undefined
      ? new Date(start.getTime() - rule.minutesBefore * 60_000)
      : jakartaDateTime(shiftDate(date, rule.daysBefore ?? 0), rule.at ?? "08:00");
    const requestedMinutes = Math.max(0, Math.floor((start.getTime() - scheduledAt.getTime()) / 60_000));
    const clamped = requestedMinutes > 40_320;
    const minutes = Math.min(requestedMinutes, 40_320);
    results.push({ method: "popup", minutes, label: rule.label, scheduledAt: clamped ? new Date(start.getTime() - minutes * 60_000) : scheduledAt, clamped, late: scheduledAt.getTime() > start.getTime() });
  }
  return results;
}

function shiftDate(value: string, daysBefore: number) {
  const date = new Date(`${value}T12:00:00+07:00`);
  date.setDate(date.getDate() - daysBefore);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

async function getRefreshToken(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("google_credentials").select("refresh_token_encrypted").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data?.refresh_token_encrypted) throw new Error("Google Calendar belum terhubung. Hubungkan melalui Pengaturan.");
  return decryptSecret(data.refresh_token_encrypted);
}

async function accessToken(userId: string) {
  const refreshToken = await getRefreshToken(userId);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", refresh_token: refreshToken, grant_type: "refresh_token" }),
    cache: "no-store",
  });
  const body = await response.json();
  if (!response.ok || typeof body.access_token !== "string") throw new Error("Token Google tidak dapat diperbarui. Hubungkan ulang Google Calendar.");
  return body.access_token as string;
}

async function calendarRequest(userId: string, path: string, init: RequestInit = {}) {
  const token = await accessToken(userId);
  const response = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers }, cache: "no-store",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiError = body.error;
    const details = Array.isArray(apiError?.errors)
      ? apiError.errors.map((item: { reason?: unknown; message?: unknown }) =>
          [item.reason, item.message].filter((value): value is string => typeof value === "string").join(": "),
        ).filter(Boolean).join("; ")
      : "";
    const message = typeof apiError?.message === "string" ? apiError.message : `Google Calendar merespons ${response.status}.`;
    throw new Error(details ? `${message} (${details})` : message);
  }
  return body;
}

async function insertOrGetEvent(userId: string, id: string, resource: Record<string, unknown>) {
  try { return await calendarRequest(userId, "/calendars/primary/events", { method: "POST", body: JSON.stringify(resource) }); }
  catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (!message.includes("duplicate") && !message.includes("already exists")) throw error;
    return calendarRequest(userId, `/calendars/primary/events/${id}`);
  }
}

export async function createCalendarEvent(userId: string, agenda: Record<string, any>, rules: ReminderRule[]) {
  const startDate = agenda.start_date as string;
  const id = String(agenda.id).replaceAll("-", "");
  const allDay = Boolean(agenda.is_all_day);
  const start = allDay ? new Date(`${startDate}T00:00:00+07:00`) : new Date(agenda.starts_at);
  const reminders = reminderMinutes(start, startDate, rules);
  const standardReminders = reminders
    .filter((reminder) => !allDay || reminder.scheduledAt.getTime() <= start.getTime())
    .map((reminder) => ({ ...reminder, minutes: reminder.scheduledAt.getTime() > start.getTime() ? 0 : reminder.minutes }));
  const laterReminders = reminders.filter((reminder) => reminder.scheduledAt.getTime() > start.getTime());
  const endUnspecified = !allDay && !agenda.ends_at;
  const compatibilityEnd = formatJakartaDateTime(new Date(start.getTime() + 60 * 60_000));
  const resource: Record<string, unknown> = {
    id,
    summary: agenda.title,
    location: agenda.location || undefined,
    description: [agenda.notes, `Jenis: ${agenda.type.replaceAll("_", " ")}`, "Dibuat setelah konfirmasi di Inbox Rizal."].filter(Boolean).join("\n\n"),
    start: allDay ? { date: startDate } : { dateTime: agenda.starts_at, timeZone: "Asia/Jakarta" },
    end: allDay ? { date: shiftDate(startDate, -1) } : { dateTime: agenda.ends_at ?? compatibilityEnd, timeZone: "Asia/Jakarta" },
    ...(endUnspecified ? { endTimeUnspecified: true } : {}),
    reminders: { useDefault: false, overrides: standardReminders.map(({ method, minutes }) => ({ method, minutes })) },
  };
  const result = await insertOrGetEvent(userId, id, resource);
  const reminderIds: string[] = [];
  if (allDay) {
    for (const [index, reminder] of laterReminders.entries()) {
      const reminderId = `${id}r${index}`;
      const companion = await insertOrGetEvent(userId, reminderId, {
        id: reminderId,
        summary: `Pengingat: ${agenda.title}`,
        description: `Pengingat otomatis untuk agenda seharian “${agenda.title}”. Notifikasi ini dibuat setelah Rizal menyetujui agenda di Inbox.`,
        start: { dateTime: formatJakartaDateTime(reminder.scheduledAt), timeZone: "Asia/Jakarta" },
        end: { dateTime: formatJakartaDateTime(new Date(reminder.scheduledAt.getTime() + 60_000)), timeZone: "Asia/Jakarta" },
        endTimeUnspecified: true,
        reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 0 }] },
      });
      reminderIds.push(companion.id);
    }
  }
  const warnings = reminderWarnings(reminders, rules, allDay);
  return { id: result.id as string, reminderIds, htmlLink: result.htmlLink as string | undefined, warnings };
}

function reminderWarnings(reminders: ReturnType<typeof reminderMinutes>, rules: ReminderRule[], allDay: boolean) {
  const warnings: string[] = [];
  if (rules.length > 5) warnings.push("Google Calendar membatasi lima pengingat per event; hanya lima aturan pertama yang digunakan.");
  if (reminders.some((r) => r.clamped)) warnings.push("Google Calendar membatasi pengingat sampai 4 minggu sebelum event; satu aturan digeser ke batas terdekat.");
  if (!allDay && reminders.some((r) => r.late)) warnings.push("Satu pengingat jatuh setelah waktu agenda, sehingga dipindahkan ke waktu mulai agenda.");
  return warnings;
}

export async function listCalendarEvents(userId: string, start: Date, end: Date) {
  const query = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100" });
  return calendarRequest(userId, `/calendars/primary/events?${query.toString()}`) as Promise<{ items?: any[] }>;
}

export async function isCalendarConnected(userId: string) {
  try { await getRefreshToken(userId); return true; } catch { return false; }
}

export function todayRange() {
  const today = jakartaToday();
  return { start: new Date(`${today}T00:00:00+07:00`), end: new Date(`${shiftDate(today, -1)}T00:00:00+07:00`) };
}
