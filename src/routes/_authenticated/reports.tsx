import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Trophy, Download, FileText, Loader2 } from "lucide-react";
import { generateSectionBooklet } from "@/lib/section-booklet";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { ExportMenu } from "@/components/ExportMenu";
import { sectionLabel, genderLabel } from "@/lib/section-label";
import { fetchAll } from "@/lib/fetch-all";
import { fetchReportPeriodData, reportRangeError } from "@/lib/report-period-data";
import { useAuthSession, useMyAccess } from "@/hooks/useAuth";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [
    { title: "التقارير والاستمارات | SchoolDesk" },
    { name: "description", content: "تقارير الطلاب وترتيب الشعب والاستمارات حسب الفترة المحددة." },
    { property: "og:title", content: "التقارير والاستمارات | SchoolDesk" },
    { property: "og:description", content: "تقارير الطلاب وترتيب الشعب والاستمارات حسب الفترة المحددة." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ReportsPage,
});

type Period = "weekly" | "monthly" | "all" | "custom";

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

function periodStart(period: Period, customFrom?: string): string | null {
  if (period === "all") return null;
  if (period === "custom") return customFrom ?? null;
  return period === "monthly" ? daysAgo(29) : daysAgo(6); // 30 / 7 days incl. today
}

function ReportsPage() {
  const { user } = useAuthSession();
  const { data: access } = useMyAccess(user?.id);
  const schoolId = access?.activeSchoolId ?? null;
  const [gradeId, setGradeId] = useState<number>(1);
  const [period, setPeriod] = useState<Period>("weekly");
  const [customFrom, setCustomFrom] = useState<string>(daysAgo(6));
  const [customTo, setCustomTo] = useState<string>(today());
  const [bookletBusy, setBookletBusy] = useState<string | null>(null);

  // Effective range: weekly = last 7 days, monthly = last 30 days,
  // custom = user-picked from/to, all = full history.
  const rangeFrom = period === "custom" ? customFrom : periodStart(period);
  const rangeTo = period === "custom" ? customTo : today();
  const bookletFrom = rangeFrom ?? "2000-01-01";
  const bookletTo = rangeTo;
  const rangeError = reportRangeError(bookletFrom, bookletTo);

  const printBooklet = async (sectionId: string, sectionNumber: number, gender: string | null) => {
    if (rangeError) return toast.error(rangeError);
    setBookletBusy(sectionId);
    try {
      const count = await generateSectionBooklet({
        gradeId,
        sectionId,
        sectionNumber,
        gender,
        from: bookletFrom,
        to: bookletTo,
      });
      toast.success(`تم تجهيز استمارة ${count} طالب`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر تجهيز الاستمارة");
    } finally {
      setBookletBusy(null);
    }
  };


  const { data: sections = [] } = useQuery({
    queryKey: ["sections-report", schoolId, gradeId],
    enabled: !!schoolId,
    queryFn: async () => {
      if (!schoolId) return [];
      const { data } = await supabase
        .from("sections")
        .select("id, section_number, gender")
        .eq("school_id", schoolId)
        .eq("grade_id", gradeId)
        .eq("is_active", true)
        .order("section_number");
      return data ?? [];
    },
  });

  const { data: ranking = [] } = useQuery({
    queryKey: ["ranking", schoolId, gradeId, rangeFrom, rangeTo],
    enabled: !!schoolId && !rangeError,
    queryFn: async () => {
      if (!schoolId) return [];
      const data = await fetchAll((start, end) => supabase
        .from("students")
        .select("id, full_name, student_number, grade_id, section_id, sections(section_number, gender)")
        .eq("school_id", schoolId)
        .eq("grade_id", gradeId)
        .eq("is_active", true).order("id").range(start, end));
      const students = (data ?? []) as Array<{
        id: string; full_name: string; student_number: string; grade_id: number;
        section_id: string | null; sections: { section_number: number; gender: string | null } | null;
      }>;
      const ids = students.map((s) => s.id);
      if (ids.length === 0) return [];
      const { marks } = await fetchReportPeriodData(ids, bookletFrom, bookletTo);
      // Weighted average (total score / total max), same formula as the marks page and student report.
      const totals: Record<string, { score: number; max: number; count: number }> = {};
      (marks ?? []).forEach((m) => {
        // Behavioral notes are stored with max_score = 0; they must not affect the average.
        if (!(Number(m.max_score) > 0)) return;
        const t = totals[m.student_id] || { score: 0, max: 0, count: 0 };
        t.score += Number(m.score);
        t.max += Number(m.max_score);
        t.count += 1;
        totals[m.student_id] = t;
      });
      return students
        .map((s) => {
          const t = totals[s.id] || { score: 0, max: 0, count: 0 };
          return { ...s, avg: t.max > 0 ? (t.score / t.max) * 100 : 0, count: t.count };
        })
        .sort((a, b) => b.avg - a.avg);
    },
  });

  const periodLabel =
    period === "weekly"
      ? "الأسبوع الحالي (آخر 7 أيام)"
      : period === "monthly"
        ? "آخر 30 يومًا"
        : period === "custom"
          ? `من ${customFrom} إلى ${customTo}`
          : "كل الفترات";

  const exportXlsx = () => {
    const ws = XLSX.utils.json_to_sheet(
      ranking.map((r, i) => ({
        "الترتيب": i + 1,
        "رقم الطالب": r.student_number,
        "الاسم": r.full_name,
        "الصف": r.grade_id,
        "الشعبة": r.sections ? `${r.sections.section_number} (${genderLabel(r.sections.gender)})` : "-",
        "المعدل": r.avg.toFixed(2),
        "عدد الدرجات": r.count,
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "الترتيب");
    XLSX.writeFile(wb, `ranking-grade-${gradeId}.xlsx`);
  };

  const gradeCols = [
    { header: "الترتيب", width: "10%", align: "center" as const },
    { header: "اسم الطالب", width: "34%" },
    { header: "رقم الطالب", width: "18%" },
    { header: "الشعبة", width: "14%" },
    { header: "المعدل %", width: "12%", align: "center" as const },
    { header: "عدد الدرجات", width: "12%", align: "center" as const },
  ];
  const sectionCols = [
    { header: "الترتيب", width: "10%", align: "center" as const },
    { header: "اسم الطالب", width: "40%" },
    { header: "رقم الطالب", width: "20%" },
    { header: "المعدل %", width: "15%", align: "center" as const },
    { header: "عدد الدرجات", width: "15%", align: "center" as const },
  ];

  const buildGradeDoc = () => {
    if (ranking.length === 0) {
      toast.error("لا توجد بيانات للتصدير");
      return null;
    }
    return {
      title: `ترتيب الصف ${gradeId} — ${periodLabel}`,
      subtitle: "ترتيب الطلاب حسب المعدل العام",
      meta: [
        { label: "الصف", value: String(gradeId) },
        { label: "الفترة", value: periodLabel },
        { label: "عدد الطلاب", value: String(ranking.length) },
      ],
      tables: [
        {
          columns: gradeCols.map((c) => c.header),
          rows: ranking.map((r, i) => [
            i + 1,
            r.full_name,
            r.student_number,
            sectionLabel(r.sections?.section_number, r.sections?.gender),
            r.avg.toFixed(2),
            r.count,
          ]),
          rowLines: (r: (string | number)[]) => [`${r[0]}. ${r[1]} — ${r[4]}`],
        },
      ],
      filename: `ranking-grade-${gradeId}`,
    };
  };

  const buildSectionDoc = (sectionId: string, sectionNumber: number, gender: string | null) => () => {
    const filtered = ranking.filter((r) => r.section_id === sectionId);
    if (filtered.length === 0) {
      toast.error("لا يوجد طلاب في هذه الشعبة");
      return null;
    }
    return {
      title: `ترتيب الصف ${gradeId} — ${sectionLabel(sectionNumber, gender)}`,
      subtitle: periodLabel,
      meta: [
        { label: "الصف", value: String(gradeId) },
        { label: "الشعبة", value: sectionLabel(sectionNumber, gender) },
        { label: "الفترة", value: periodLabel },
        { label: "عدد الطلاب", value: String(filtered.length) },
      ],
      tables: [
        {
          columns: sectionCols.map((c) => c.header),
          rows: filtered.map((r, i) => [i + 1, r.full_name, r.student_number, r.avg.toFixed(2), r.count]),
          rowLines: (r: (string | number)[]) => [`${r[0]}. ${r[1]} — ${r[3]}`],
        },
      ],
      filename: `ranking-grade-${gradeId}-section-${sectionNumber}`,
    };
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">التقارير والترتيب</h1>
        <p className="text-sm text-muted-foreground">ترتيب الطلاب حسب المعدل العام مع تصدير PDF للصف وكل شعبة</p>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label>الصف:</Label>
              <select
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={gradeId}
                onChange={(e) => setGradeId(Number(e.target.value))}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>{`الصف ${g}`}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Label>الفترة:</Label>
              <select
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={period}
                onChange={(e) => setPeriod(e.target.value as Period)}
              >
                <option value="weekly">أسبوعي (آخر 7 أيام)</option>
                <option value="monthly">شهري (آخر 30 يومًا)</option>
                <option value="all">كل الفترات</option>
                <option value="custom">فترة مخصصة</option>
              </select>
            </div>
            {period === "custom" && (
              <div className="flex items-center gap-2">
                <Label>من:</Label>
                <input
                  type="date"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={customFrom}
                  max={customTo}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
                <Label>إلى:</Label>
                <input
                  type="date"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={customTo}
                  min={customFrom}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportXlsx} disabled={ranking.length === 0}>
              <Download className="ml-2 h-4 w-4" /> Excel
            </Button>
            <ExportMenu
              variant="default"
              label="تصدير الصف بأكمله"
              sectionTargets={sections.map((s) => ({ id: s.id, label: sectionLabel(s.section_number, s.gender) }))}
              doc={buildGradeDoc}
              disabled={ranking.length === 0}
              pdfColumns={gradeCols}
            />
          </div>
        </CardHeader>

        {sections.length > 0 && (
          <div className="border-t px-6 py-3">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">تصدير لكل شعبة (PDF / نص / واتساب):</div>
            <div className="flex flex-wrap gap-2">
              {sections.map((s) => (
                <ExportMenu
                  key={s.id}
                  size="sm"
                  variant="secondary"
                  label={sectionLabel(s.section_number, s.gender)}
                  sectionId={s.id}
                  doc={buildSectionDoc(s.id, s.section_number, s.gender)}
                  pdfColumns={sectionCols}
                />
              ))}
            </div>
          </div>
        )}

        {sections.length > 0 && (
          <div className="border-t px-6 py-3">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">
              استمارة الشعبة (فهرس + صفحة لكل طالب مع الرسوم البيانية) — {periodLabel}:
            </div>
            <div className="flex flex-wrap gap-2">
              {sections.map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant="outline"
                  disabled={bookletBusy !== null || !!rangeError}
                  onClick={() => printBooklet(s.id, s.section_number, s.gender)}
                >
                  {bookletBusy === s.id ? (
                    <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="ml-2 h-4 w-4" />
                  )}
                  استمارة {sectionLabel(s.section_number, s.gender)}
                </Button>
              ))}
            </div>
          </div>
        )}

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الترتيب</TableHead>
                <TableHead className="text-right">الطالب</TableHead>
                <TableHead className="text-right">رقم الطالب</TableHead>
                <TableHead className="text-right">الشعبة</TableHead>
                <TableHead className="text-right">المعدل</TableHead>
                <TableHead className="text-right">عدد الدرجات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranking.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    لا توجد بيانات
                  </TableCell>
                </TableRow>
              )}
              {ranking.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {i === 0 && (
                      <Badge className="bg-warning text-warning-foreground">
                        <Trophy className="ml-1 h-3 w-3" /> 1
                      </Badge>
                    )}
                    {i === 1 && (
                      <Badge className="bg-muted">
                        <Trophy className="ml-1 h-3 w-3" /> 2
                      </Badge>
                    )}
                    {i === 2 && (
                      <Badge className="bg-muted">
                        <Trophy className="ml-1 h-3 w-3" /> 3
                      </Badge>
                    )}
                    {i > 2 && <span className="font-mono">{i + 1}</span>}
                  </TableCell>
                  <TableCell className="font-medium">{r.full_name}</TableCell>
                  <TableCell className="font-mono">{r.student_number}</TableCell>
                  <TableCell>{r.sections ? `${r.sections.section_number} (${genderLabel(r.sections.gender)})` : "-"}</TableCell>
                  <TableCell className="font-mono">{r.avg.toFixed(2)}</TableCell>
                  <TableCell>{r.count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
