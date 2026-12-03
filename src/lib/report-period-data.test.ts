import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; student_id: string; date: string; max_score?: number };
const state = vi.hoisted(() => ({ rows: {} as Record<string, Row[]>, ranges: [] as number[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      let rows = [...(state.rows[table] ?? [])];
      const query = {
        select: () => query,
        in: (_column: string, ids: string[]) => { rows = rows.filter((r) => ids.includes(r.student_id)); return query; },
        gte: (_column: string, from: string) => { rows = rows.filter((r) => r.date >= from); return query; },
        lte: (_column: string, to: string) => { rows = rows.filter((r) => r.date <= to); return query; },
        order: () => query,
        range: (from: number, to: number) => {
          state.ranges.push(from);
          return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
        },
      };
      return query;
    },
  },
}));

import { fetchReportPeriodData, reportRangeError } from "./report-period-data";

beforeEach(() => { state.rows = {}; state.ranges = []; });

describe("report date-range data", () => {
  it("keeps all 1501 marks and notes within the chosen period, beyond the 1000-row cap", async () => {
    state.rows["daily_marks"] = Array.from({ length: 1501 }, (_, i) => ({ id: String(i), student_id: "s", date: "2026-11-10", max_score: i % 2 ? 10 : 0 }));
    const { marks } = await fetchReportPeriodData(["s"], "2026-11-01", "2026-11-30");
    expect(marks).toHaveLength(1501);
    expect(marks.filter((r) => r.max_score === 0)).toHaveLength(751);
    expect(state.ranges).toContain(1000);
  });

  it("includes both boundary dates and excludes outside dates and other students", async () => {
    const rows = [
      { id: "before", student_id: "s", date: "2026-10-31" },
      { id: "start", student_id: "s", date: "2026-11-01" },
      { id: "end", student_id: "s", date: "2026-11-30" },
      { id: "after", student_id: "s", date: "2026-12-01" },
      { id: "other", student_id: "other", date: "2026-11-10" },
    ];
    state.rows["daily_marks"] = rows;
    state.rows["attendance"] = rows;
    const result = await fetchReportPeriodData(["s"], "2026-11-01", "2026-11-30");
    expect(result.marks.map((r) => r.id)).toEqual(["start", "end"]);
    expect(result.attendance.map((r) => r.id)).toEqual(["start", "end"]);
  });

  it("fetches every attendance day when the result exceeds 1000 entries", async () => {
    state.rows["attendance"] = Array.from({ length: 1100 }, (_, i) => ({ id: String(i), student_id: "s", date: "2026-11-10" }));
    expect((await fetchReportPeriodData(["s"], "2026-11-10", "2026-11-10")).attendance).toHaveLength(1100);
  });

  it("rejects missing, impossible, or reversed dates instead of exporting misleading empty data", () => {
    expect(reportRangeError("", "2026-11-30")).not.toBeNull();
    expect(reportRangeError("2026-02-30", "2026-11-30")).not.toBeNull();
    expect(reportRangeError("2026-11-30", "2026-11-01")).not.toBeNull();
    expect(reportRangeError("2026-11-10", "2026-11-10")).toBeNull();
  });
});