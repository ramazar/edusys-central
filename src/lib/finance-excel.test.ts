import { describe, expect, it } from "vitest";
import { createFinanceWorkbook, type FinanceExportRow } from "./finance-excel";
import { fetchAll } from "./fetch-all";

const record = (id: string, amount: number, currency: "SYP" | "USD" = "SYP"): FinanceExportRow => ({ id, amount, currency, date: "2026-12-02", source: "دفعة طالب", person: "", category: "", description: "" });

describe("financial Excel export", () => {
  it("exports all 1195 payments rather than the latest 300", async () => {
    const records = Array.from({ length: 1195 }, (_, i) => record(String(i), 10));
    const fetched = await fetchAll((from, to) => Promise.resolve({ data: records.slice(from, to + 1), error: null }));
    const workbook = createFinanceWorkbook("School", fetched, [], []);
    expect(workbook.Sheets["الإيرادات"]?.["!ref"]).toBe("A1:H1196");
    expect(workbook.Sheets["الملخص"]?.["B5"]?.v).toBe(11950);
  });

  it("keeps currencies separate and calculates cash after expenses and withdrawals", () => {
    const workbook = createFinanceWorkbook("School", [record("1", 100), record("2", 40, "USD")], [record("3", 25)], [record("4", 20)]);
    const summary = workbook.Sheets["الملخص"];
    expect(summary?.["B5"]?.v).toBe(100);
    expect(summary?.["B6"]?.v).toBe(40);
    expect(summary?.["F5"]?.v).toBe(55);
    expect(summary?.["F6"]?.v).toBe(40);
    expect(summary?.["F5"]?.f).toBe("D5-E5");
  });

  it("treats user-supplied spreadsheet formulas as text", () => {
    const row = { ...record("1", 10), description: '=HYPERLINK("https://example.com")' };
    const workbook = createFinanceWorkbook("School", [row], [], []);
    expect(workbook.Sheets["الإيرادات"]?.["E2"]?.t).toBe("s");
    expect(workbook.Sheets["الإيرادات"]?.["E2"]?.f).toBeUndefined();
  });
});