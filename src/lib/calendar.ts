import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto";
import { jakartaToday } from "@/lib/dates.mjs";
import { dueCountsByDate, planDailyEventChanges } from "@/lib/relearn-schedule.mjs";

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

async function calendarRequestWithToken(token: string, path: string, init: RequestInit = {}) {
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

async function calendarRequest(userId: string, path: string, init: RequestInit = {}) {
  return calendarRequestWithToken(await accessToken(userId), path, init);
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
  const query = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100", fields: "items(id,summary,description,location,start,end,htmlLink,status)" });
  return calendarRequest(userId, `/calendars/primary/events?${query.toString()}`) as Promise<{ items?: any[] }>;
}

export async function listCalendarEventRanges(userId: string, ranges: { start: Date; end: Date }[]) {
  const token = await accessToken(userId);
  return Promise.all(ranges.map(async ({ start, end }) => {
    const query = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100", fields: "items(id,summary,description,location,start,end,htmlLink,status)" });
    return calendarRequestWithToken(token, `/calendars/primary/events?${query.toString()}`) as Promise<{ items?: any[] }>;
  }));
}

export async function isCalendarConnected(userId: string) {
  try { await getRefreshToken(userId); return true; } catch { return false; }
}

async function ensureRelearnCalendar(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data: settings, error } = await admin.from("settings").select("relearn_calendar_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (settings?.relearn_calendar_id) return settings.relearn_calendar_id as string;

  const calendars = await calendarRequest(userId, "/users/me/calendarList?maxResults=250");
  const existing = (calendars.items ?? []).find((item: any) => item.summary === "Re-learn" && item.accessRole === "owner");
  const created = existing ?? await calendarRequest(userId, "/calendars", {
    method: "POST", body: JSON.stringify({ summary: "Re-learn", timeZone: "Asia/Jakarta" }),
  });
  if (!created.id) throw new Error("Google Calendar tidak mengembalikan ID kalender Re-learn.");
  const { error: saveError } = settings
    ? await admin.from("settings").update({ relearn_calendar_id: created.id }).eq("user_id", userId)
    : await admin.from("settings").upsert({ user_id: userId, timezone: "Asia/Jakarta", relearn_calendar_id: created.id });
  if (saveError) throw saveError;
  return created.id as string;
}

function relearnEventResource(eventDate: string, time: string, count: number, eventId: string) {
  const startAt = new Date(`${eventDate}T${time}:00+07:00`);
  const endAt = new Date(startAt.getTime() + 15 * 60_000);
  return {
    id: eventId,
    summary: `Re-learn · ${count} pertanyaan`,
    description: `${count} pertanyaan Re-learn jatuh tempo. Buka aplikasi Rizal untuk memulai sesi.`,
    start: { dateTime: formatJakartaDateTime(startAt), timeZone: "Asia/Jakarta" },
    end: { dateTime: formatJakartaDateTime(endAt), timeZone: "Asia/Jakarta" },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 0 }] },
    extendedProperties: { private: { source: "ruang-rizal-relearn", eventDate } },
  };
}

export async function syncRelearnCalendarEvents(userId: string, forceUpdate = false) {
  const admin = createSupabaseAdminClient();
  const [{ data: cards, error: cardsError }, { data: existing, error: existingError }, { data: settings, error: settingsError }] = await Promise.all([
    admin.from("recall_card").select("next_due").eq("user_id", userId),
    admin.from("relearn_daily_event").select("event_date,event_id,due_count").eq("user_id", userId),
    admin.from("settings").select("relearn_time").eq("user_id", userId).maybeSingle(),
  ]);
  if (cardsError) throw cardsError;
  if (existingError) throw existingError;
  if (settingsError) throw settingsError;

  const today = jakartaToday();
  const desired = dueCountsByDate(cards ?? [], today);
  const changes = planDailyEventChanges(existing ?? [], desired, forceUpdate);
  if (!changes.length) return { created: 0, updated: 0, deleted: 0 };

  const calendarId = await ensureRelearnCalendar(userId);
  const time = String(settings?.relearn_time || "19:00").slice(0, 5);
  let created = 0;
  let updated = 0;
  let deleted = 0;

  for (const change of changes) {
    const eventId = change.event_id || createHash("sha256").update(`${userId}:${change.event_date}`).digest("hex").slice(0, 32);
    const path = `/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`;
    if (change.action === "delete") {
      try { await calendarRequest(userId, path, { method: "DELETE" }); }
      catch (error) {
        const message = error instanceof Error ? error.message.toLowerCase() : "";
        if (!message.includes("not found") && !message.includes("404")) throw error;
      }
      const { error } = await admin.from("relearn_daily_event").delete().eq("user_id", userId).eq("event_date", change.event_date);
      if (error) throw error;
      deleted += 1;
      continue;
    }

    const resource = relearnEventResource(change.event_date, time, change.due_count, eventId);
    if (change.action === "create") {
      try {
        await calendarRequest(userId, `/calendars/${encodeURIComponent(calendarId)}/events`, { method: "POST", body: JSON.stringify(resource) });
      } catch (error) {
        const message = error instanceof Error ? error.message.toLowerCase() : "";
        if (!message.includes("duplicate") && !message.includes("already exists")) throw error;
        await calendarRequest(userId, path, { method: "PUT", body: JSON.stringify(resource) });
      }
      created += 1;
    } else {
      await calendarRequest(userId, path, { method: "PUT", body: JSON.stringify(resource) });
      updated += 1;
    }
    const { error } = await admin.from("relearn_daily_event").upsert({ user_id: userId, event_date: change.event_date, event_id: eventId, due_count: change.due_count, updated_at: new Date().toISOString() }, { onConflict: "user_id,event_date" });
    if (error) throw error;
  }
  return { created, updated, deleted };
}

export function todayRange() {
  const today = jakartaToday();
  return { start: new Date(`${today}T00:00:00+07:00`), end: new Date(`${shiftDate(today, -1)}T00:00:00+07:00`) };
}
