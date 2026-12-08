export const DEFAULT_STUDY_INTERVALS = Object.freeze([1, 3, 7, 14, 30]);

export function jakartaDate(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(value);
}

export function addDaysWib(date, days) {
  const value = new Date(`${date}T12:00:00+07:00`);
  value.setDate(value.getDate() + days);
  return jakartaDate(value);
}

export function nextRecallState(stage, result, reviewDate, intervals = DEFAULT_STUDY_INTERVALS) {
  if (result !== "remembered" && result !== "forgot") throw new Error("Hasil review tidak valid.");
  if (!Array.isArray(intervals) || intervals.length < 1) throw new Error("Jenjang pengulangan belum diatur.");
  const currentStage = Math.max(1, Math.min(intervals.length, Math.trunc(stage || 1)));
  const nextStage = result === "remembered" ? Math.min(currentStage + 1, intervals.length) : 1;
  const interval = intervals[nextStage - 1];
  return { stage: nextStage, next_due: addDaysWib(reviewDate, interval) };
}

export function dueCountsByDate(cards, today = jakartaDate()) {
  return cards.reduce((counts, card) => {
    const eventDate = card.next_due < today ? today : card.next_due;
    counts[eventDate] = (counts[eventDate] || 0) + 1;
    return counts;
  }, {});
}

export function planDailyEventChanges(existingRows, desiredCounts, forceUpdate = false) {
  const existing = new Map(existingRows.map((row) => [row.event_date, row]));
  const changes = [];
  for (const [eventDate, count] of Object.entries(desiredCounts)) {
    const prior = existing.get(eventDate);
    if (!prior) changes.push({ action: "create", event_date: eventDate, due_count: count });
    else if (prior.due_count !== count || forceUpdate) changes.push({ action: "update", event_date: eventDate, event_id: prior.event_id, due_count: count });
    existing.delete(eventDate);
  }
  for (const row of existing.values()) changes.push({ action: "delete", event_date: row.event_date, event_id: row.event_id });
  return changes.sort((a, b) => a.event_date.localeCompare(b.event_date));
}
