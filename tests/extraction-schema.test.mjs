import test from "node:test";
import assert from "node:assert/strict";
import { extractionSchema } from "../src/lib/extraction-schema.mjs";
import { parseIndonesianDateRelative } from "../src/lib/dates.mjs";

const reference = new Date("2027-01-04T02:00:00.000Z");
const item = (overrides = {}) => ({ type: "rapat_acara", title: "Rapat", date: "2027-01-05", start_time: "10:00", end_time: "", location: "", notes: "", confidence: "tinggi", uncertain_fields: [], ...overrides });

test("accepts a realistic meeting with time", () => {
  const date = parseIndonesianDateRelative("Rapat besok", reference);
  assert.equal(extractionSchema.safeParse({ schedules: [item({ date, start_time: "13:30", end_time: "15:00", location: "Ruang BEM" })] }).success, true);
});

test("accepts an event without time and marks the missing time uncertain", () => {
  assert.equal(extractionSchema.safeParse({ schedules: [item({ title: "Seminar kampus", start_time: "", date: "2027-01-10", uncertain_fields: ["start_time"] })] }).success, true);
});

test("accepts a task deadline with a date but no time", () => {
  assert.equal(extractionSchema.safeParse({ schedules: [item({ type: "tugas_kuliah", title: "Kumpulkan laporan praktikum", date: "2027-01-12", start_time: "", uncertain_fields: ["start_time"] })] }).success, true);
});

test("accepts two separate schedules from one message", () => {
  assert.equal(extractionSchema.safeParse({ schedules: [item(), item({ type: "tugas_kuliah", title: "Kumpulkan proposal", date: "2027-01-09", start_time: "", uncertain_fields: ["start_time"] })] }).success, true);
});

test("accepts a message containing no schedule", () => {
  assert.deepEqual(extractionSchema.parse({ schedules: [] }), { schedules: [] });
});

test("rejects malformed data and missing uncertainty flags", () => {
  assert.equal(extractionSchema.safeParse({ schedules: [item({ date: "", uncertain_fields: [] })] }).success, false);
  assert.equal(extractionSchema.safeParse({ schedules: [item({ start_time: "25:90" })] }).success, false);
});
