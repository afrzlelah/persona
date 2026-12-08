import { z } from "zod";

export const agendaTypeSchema = z.enum(["rapat_acara", "tugas_kuliah", "lomba_deadline"]);

export const extractedScheduleSchema = z.object({
  type: agendaTypeSchema,
  title: z.string().trim().min(1).max(240),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal("")),
  end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal("")),
  location: z.string().max(500),
  notes: z.string().max(4000),
  confidence: z.enum(["tinggi", "sedang", "rendah"]),
  uncertain_fields: z.array(z.enum(["type", "title", "date", "start_time", "end_time", "location", "notes"])),
}).superRefine((item, ctx) => {
  if (!item.date && !item.uncertain_fields.includes("date")) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["uncertain_fields"], message: "Tanggal kosong harus ditandai tidak pasti." });
  }
  if (item.date) {
    const [year, month, day] = item.date.split("-").map(Number);
    const value = new Date(Date.UTC(year, month - 1, day));
    if (value.toISOString().slice(0, 10) !== item.date) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["date"], message: "Tanggal kalender tidak valid." });
    }
  }
  if (!item.start_time && !item.uncertain_fields.includes("start_time")) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["uncertain_fields"], message: "Jam mulai kosong harus ditandai tidak pasti." });
  }
  if (item.end_time && !item.start_time) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["end_time"], message: "Jam selesai memerlukan jam mulai." });
  }
});

export const extractionSchema = z.object({ schedules: z.array(extractedScheduleSchema).max(12) });

export const geminiResponseSchema = {
  type: "OBJECT",
  properties: {
    schedules: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["rapat_acara", "tugas_kuliah", "lomba_deadline"] },
          title: { type: "STRING" },
          date: { type: "STRING" },
          start_time: { type: "STRING" },
          end_time: { type: "STRING" },
          location: { type: "STRING" },
          notes: { type: "STRING" },
          confidence: { type: "STRING", enum: ["tinggi", "sedang", "rendah"] },
          uncertain_fields: { type: "ARRAY", items: { type: "STRING", enum: ["type", "title", "date", "start_time", "end_time", "location", "notes"] } },
        },
        required: ["type", "title", "date", "start_time", "end_time", "location", "notes", "confidence", "uncertain_fields"],
      },
    },
  },
  required: ["schedules"],
};
