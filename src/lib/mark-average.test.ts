import { describe, expect, it } from "vitest";
import { markAverage, markAveragesBy } from "./mark-average";

describe("equal-weight percentage averages", () => {
  it("converts every mark to 100 before summing and dividing by count", () => {
    expect(markAverage([{ score: 10, max_score: 10 }, { score: 50, max_score: 100 }]))
      .toEqual({ total: 150, count: 2, max: 200, pct: 75 });
  });
  it("does not count note-only rows, but counts zero scores", () => {
    expect(markAverage([{ score: 10, max_score: 10 }, { score: 0, max_score: 20 }, { score: 0, max_score: 0 }]).pct).toBe(50);
    expect(markAverage([{ score: 0, max_score: 0 }]).count).toBe(0);
  });
  it("weights all mark types equally without rounding individual percentages", () => {
    const marks = ["teacher", "supervision", "probe", "study", "recitation", "exam"].map((mark_type, i) => ({ mark_type, score: i + 1, max_score: 7 }));
    expect(markAverage(marks).count).toBe(6);
    expect(markAverage(marks).pct).toBeCloseTo(50, 10);
  });
  it("uses the same formula within each student or subject group", () => {
    const results = markAveragesBy([
      { student: "a", score: 10, max_score: 10 },
      { student: "a", score: 50, max_score: 100 },
      { student: "b", score: 70, max_score: 100 },
    ], (m) => m.student);
    expect(results.get("a")?.pct).toBe(75);
    expect(results.get("b")?.pct).toBe(70);
  });
});