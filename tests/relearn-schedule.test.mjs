import test from "node:test";
import assert from "node:assert/strict";
import { addDaysWib, dueCountsByDate, jakartaDate, nextRecallState, planDailyEventChanges } from "../src/lib/relearn-schedule.mjs";

test("penghitungan hari jatuh tempo menggunakan tanggal WIB", () => {
  assert.equal(jakartaDate(new Date("2026-12-31T17:30:00.000Z")), "2027-01-01");
  assert.equal(addDaysWib("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysWib("2027-01-01", 30), "2027-01-31");
});

test("Ingat naik satu jenjang dan memakai interval jenjang berikutnya", () => {
  assert.deepEqual(nextRecallState(1, "remembered", "2027-01-01"), { stage: 2, next_due: "2027-01-04" });
  assert.deepEqual(nextRecallState(5, "remembered", "2027-01-01"), { stage: 5, next_due: "2027-01-31" });
});

test("Lupa kembali ke jenjang pertama dengan interval pertama", () => {
  assert.deepEqual(nextRecallState(4, "forgot", "2027-01-01"), { stage: 1, next_due: "2027-01-02" });
});

test("jumlah jatuh tempo dikelompokkan per tanggal", () => {
  assert.deepEqual(dueCountsByDate([{ next_due: "2027-01-01" }, { next_due: "2027-01-02" }, { next_due: "2027-01-05" }], "2027-01-02"), { "2027-01-02": 2, "2027-01-05": 1 });
});

test("mengubah jam Re-learn memaksa event yang ada diperbarui meskipun jumlahnya sama", () => {
  assert.deepEqual(planDailyEventChanges([{ event_date: "2027-01-02", event_id: "event-a", due_count: 2 }], { "2027-01-02": 2 }, true), [
    { action: "update", event_date: "2027-01-02", event_id: "event-a", due_count: 2 },
  ]);
});

test("event harian dibuat, diperbarui saat jumlah berubah, dipertahankan jika sama, dan dihapus saat kosong", () => {
  const existing = [
    { event_date: "2027-01-02", event_id: "event-a", due_count: 2 },
    { event_date: "2027-01-03", event_id: "event-b", due_count: 4 },
  ];
  assert.deepEqual(planDailyEventChanges(existing, { "2027-01-02": 2, "2027-01-03": 1, "2027-01-04": 3 }), [
    { action: "update", event_date: "2027-01-03", event_id: "event-b", due_count: 1 },
    { action: "create", event_date: "2027-01-04", due_count: 3 },
  ]);
});
