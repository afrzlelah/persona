import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { financeCsv, loadMonthlyFinanceReport, monthRange } from "@/lib/finance-report-server";
import { errorMessage } from "@/lib/error-message";

export async function GET(request: Request) {
  try {
    const user = await requireAllowedUser();
    const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(new URL(request.url).searchParams.get("month"));
    monthRange(month);
    const report = await loadMonthlyFinanceReport(user.id, month);
    return new Response(financeCsv(report), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="keuangan-${month}.csv"`, "cache-control": "no-store" } });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "CSV belum dapat diunduh.") }, { status });
  }
}
