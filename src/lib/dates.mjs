const weekdays = {
  minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3,
  kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6,
};

function isoLocalDate(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function referenceDateInJakarta(value) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function addDays(anchor, days) {
  const result = new Date(anchor);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Deterministic subset of Indonesian relative dates. Returns null when not a known phrase. */
export function parseIndonesianDateRelative(text, reference = new Date()) {
  const normalized = text.toLocaleLowerCase("id-ID").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const mentions = normalized.match(/\b(?:hari ini|besok|esok|lusa|minggu|ahad|senin|selasa|rabu|kamis|jum'?at|sabtu)\b/g) || [];
  if (mentions.length !== 1) return null;
  const anchor = referenceDateInJakarta(reference);
  const [year, month, day] = anchor.split("-").map(Number);
  const dayAnchor = new Date(Date.UTC(year, month - 1, day));
  if (/\bhari ini\b/.test(normalized)) return anchor;
  if (/\bbesok\b|\besok\b/.test(normalized)) return isoLocalDate(addDays(dayAnchor, 1));
  if (/\blusa\b/.test(normalized)) return isoLocalDate(addDays(dayAnchor, 2));

  if (/\bminggu depan\b/.test(normalized) && !/\bhari minggu depan\b/.test(normalized)) return null;
  const match = normalized.match(/\b(minggu|ahad|senin|selasa|rabu|kamis|jum'?at|sabtu)(?:\s+depan)?\b/);
  if (!match) return null;
  const target = weekdays[match[1]];
  const delta = (target - dayAnchor.getUTCDay() + 7) % 7 || 7;
  return isoLocalDate(addDays(dayAnchor, delta));
}

/** Current time and date explicitly anchored to WIB for prompts and UI. */
export function jakartaNow(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(date).replace(" ", "T");
}

export function jakartaToday(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
