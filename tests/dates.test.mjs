import test from "node:test";
import assert from "node:assert/strict";
import { parseIndonesianDateRelative } from "../src/lib/dates.mjs";

const reference = new Date("2027-01-04T02:00:00.000Z"); // Senin, 09:00 WIB

test("parses besok and lusa relative to Jakarta calendar date", () => {
  assert.equal(parseIndonesianDateRelative("Rapat besok jam 10", reference), "2027-01-05");
  assert.equal(parseIndonesianDateRelative("Deadline lusa", reference), "2027-01-06");
});

test("parses weekday names as the next matching weekday", () => {
  assert.equal(parseIndonesianDateRelative("Kamis depan ada rapat", reference), "2027-01-07");
  assert.equal(parseIndonesianDateRelative("Senin depan", reference), "2027-01-11");
});

test("returns null for dates it cannot safely infer", () => {
  assert.equal(parseIndonesianDateRelative("Acara minggu depan", reference), null);
  assert.equal(parseIndonesianDateRelative("tanggalnya nanti dikabari", reference), null);
  assert.equal(parseIndonesianDateRelative("Rapat hari ini, kumpulkan tugas besok", reference), null);
});
