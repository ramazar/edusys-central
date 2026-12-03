import * as XLSX from "xlsx";
import { CURRENCIES, currencyLabel, type Currency } from "./currency";

export type FinanceExportRow = {
  id: string;
  date: string;
  source: string;
  person: string;
  category: string;
  description: string;
  amount: number;
  currency: Currency;
};

export function createFinanceWorkbook(schoolName: string, income: FinanceExportRow[], expenses: FinanceExportRow[], withdrawals: FinanceExportRow[]) {
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };
  const summary = XLSX.utils.aoa_to_sheet([
    ["السجلات المالية", schoolName],
    ["تاريخ التصدير", new Date().toISOString().slice(0, 10)],
    [],
    ["العملة", "الإيرادات", "المصروفات", "الصافي", "المسحوبات", "النقد في الصندوق"],
  ]);
  XLSX.utils.book_append_sheet(workbook, summary, "الملخص");
  const groups = [
    { name: "الإيرادات", rows: income },
    { name: "المصروفات", rows: expenses },
    { name: "المسحوبات", rows: withdrawals },
  ];
  for (const group of groups) {
    const rows = [...group.rows].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const sheet = XLSX.utils.aoa_to_sheet([
      ["التاريخ", "المصدر", "الاسم", "الفئة", "الوصف / الملاحظات", "المبلغ", "العملة", "معرّف السجل"],
      ...rows.map((r) => [r.date, r.source, r.person, r.category, r.description, r.amount, r.currency, r.id]),
    ]);
    sheet["!cols"] = [14, 20, 28, 24, 48, 20, 12, 40].map((wch) => ({ wch }));
    sheet["!autofilter"] = { ref: `A1:H${rows.length + 1}` };
    for (let index = 0; index < rows.length; index++) {
      const cell = sheet[`F${index + 2}`];
      if (cell) cell.z = '#,##0.##;(#,##0.##);"-"';
    }
    XLSX.utils.book_append_sheet(workbook, sheet, group.name);
  }
  CURRENCIES.forEach((currency, index) => {
    const row = index + 5;
    summary[`A${row}`] = { t: "s", v: `${currency} (${currencyLabel[currency]})` };
    for (const [column, group] of [["B", groups[0]], ["C", groups[1]], ["E", groups[2]]] as const) {
      if (!group) continue;
      const end = Math.max(2, group.rows.length + 1);
      summary[`${column}${row}`] = {
        t: "n", f: `SUMIF('${group.name}'!G2:G${end},"${currency}",'${group.name}'!F2:F${end})`,
        v: group.rows.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amount, 0),
        z: '#,##0.##;(#,##0.##);"-"',
      };
    }
    const inc = income.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amount, 0);
    const exp = expenses.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amount, 0);
    const drawn = withdrawals.filter((r) => r.currency === currency).reduce((sum, r) => sum + r.amount, 0);
    summary[`D${row}`] = { t: "n", f: `B${row}-C${row}`, v: inc - exp, z: '#,##0.##;(#,##0.##);"-"' };
    summary[`F${row}`] = { t: "n", f: `D${row}-E${row}`, v: inc - exp - drawn, z: '#,##0.##;(#,##0.##);"-"' };
  });
  summary["!ref"] = "A1:F6";
  summary["!cols"] = [24, 28, 24, 24, 24, 28].map((wch) => ({ wch }));
  return workbook;
}