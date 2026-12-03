import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "./fetch-all";

export function reportRangeError(from: string, to: string): string | null {
  const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!valid(from) || !valid(to)) return "اختر تاريخ بداية ونهاية صالحين";
  if (from > to) return "تاريخ البداية يجب ألا يكون بعد تاريخ النهاية";
  return null;
}

/** Every record inside the inclusive selected dates, with stable pagination. */
export async function fetchReportPeriodData(studentIds: string[], from: string, to: string) {
  const error = reportRangeError(from, to);
  if (error) throw new Error(error);
  const chunks = [];
  for (let index = 0; index < studentIds.length; index += 40) {
    const ids = studentIds.slice(index, index + 40);
    const [marks, attendance] = await Promise.all([
      fetchAll((start, end) => supabase.from("daily_marks").select("*")
        .in("student_id", ids).gte("date", from).lte("date", to)
        .order("date").order("id").range(start, end)),
      fetchAll((start, end) => supabase.from("attendance").select("*")
        .in("student_id", ids).gte("date", from).lte("date", to)
        .order("date").order("id").range(start, end)),
    ]);
    chunks.push({ marks, attendance });
  }
  return { marks: chunks.flatMap((chunk) => chunk.marks), attendance: chunks.flatMap((chunk) => chunk.attendance) };
}