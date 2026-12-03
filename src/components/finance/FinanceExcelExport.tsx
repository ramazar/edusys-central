import { useState } from "react";
import { FileSpreadsheet, Download, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { asCurrency } from "@/lib/currency";
import type { FinanceExportRow } from "@/lib/finance-excel";

export default function FinanceExcelExport({ schoolId }: { schoolId: string | null }) {
  const [loading, setLoading] = useState(false);
  const [prepared, setPrepared] = useState<{ blob: Blob; filename: string; count: number } | null>(null);
  const prepare = async () => {
    if (!schoolId || loading) return;
    setLoading(true);
    try {
      const [school, manualIncome, studentPayments, manualExpenses, teacherPayments, workerPayments, withdrawals, excel, formatter] = await Promise.all([
        supabase.from("schools").select("name").eq("id", schoolId).single(),
        fetchAll((from, to) => supabase.from("income_entries").select("*").eq("school_id", schoolId).order("id").range(from, to)),
        fetchAll((from, to) => supabase.from("student_payments").select("*, students(full_name)").eq("school_id", schoolId).order("id").range(from, to)),
        fetchAll((from, to) => supabase.from("expenses").select("*").eq("school_id", schoolId).order("id").range(from, to)),
        fetchAll((from, to) => supabase.from("teacher_payments").select("*, teachers(full_name)").eq("school_id", schoolId).order("id").range(from, to)),
        fetchAll((from, to) => supabase.from("worker_payments").select("*, workers(full_name)").eq("school_id", schoolId).order("id").range(from, to)),
        fetchAll((from, to) => supabase.from("vault_withdrawals").select("*").eq("school_id", schoolId).order("id").range(from, to)),
        import("xlsx"),
        import("@/lib/finance-excel"),
      ]);
      if (school.error) throw school.error;
      const income: FinanceExportRow[] = [
        ...manualIncome.map((r) => ({ id: r.id, date: r.entry_date, source: "قيد يدوي", person: "", category: r.category, description: r.description ?? "", amount: Number(r.amount), currency: asCurrency(r.currency) })),
        ...studentPayments.map((r) => ({ id: r.id, date: r.payment_date, source: "دفعة طالب", person: r.students?.full_name ?? "", category: "أقساط الطلاب", description: [r.method, r.reference, r.notes].filter(Boolean).join(" — "), amount: Number(r.amount), currency: asCurrency(r.currency) })),
      ];
      const expenses: FinanceExportRow[] = [
        ...manualExpenses.map((r) => ({ id: r.id, date: r.entry_date, source: "قيد يدوي", person: "", category: r.category, description: r.description ?? "", amount: Number(r.amount), currency: asCurrency(r.currency) })),
        ...teacherPayments.map((r) => ({ id: r.id, date: r.payment_date, source: "راتب معلم", person: r.teachers?.full_name ?? "", category: "رواتب المعلمين", description: r.notes ?? "", amount: Number(r.amount), currency: asCurrency(r.currency) })),
        ...workerPayments.map((r) => ({ id: r.id, date: r.payment_date, source: "راتب عامل", person: r.workers?.full_name ?? "", category: "رواتب العمال", description: r.notes ?? "", amount: Number(r.amount), currency: asCurrency(r.currency) })),
      ];
      const drawn: FinanceExportRow[] = withdrawals.map((r) => ({ id: r.id, date: r.withdrawn_at, source: "سحب من الصندوق", person: "", category: "مسحوبات", description: r.notes ?? "", amount: Number(r.amount), currency: asCurrency(r.currency) }));
      const name = school.data.name;
      const workbook = formatter.createFinanceWorkbook(name, income, expenses, drawn);
      const bytes = excel.write(workbook, { bookType: "xlsx", type: "array" });
      setPrepared({ blob: new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename: `السجلات المالية - ${name.replace(/[\\/:*?"<>|]/g, "-")} - ${new Date().toISOString().slice(0, 10)}.xlsx`, count: income.length + expenses.length + drawn.length });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تصدير السجلات المالية");
    } finally {
      setLoading(false);
    }
  };
  const download = () => {
    if (!prepared) return;
    const url = URL.createObjectURL(prepared.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = prepared.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setPrepared(null);
  };
  return <>
    <Button variant="outline" disabled={!schoolId || loading} onClick={prepare}>
      {loading ? <LoaderCircle className="ml-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="ml-2 h-4 w-4" />}
      {loading ? "جارٍ تجهيز الملف…" : "تصدير Excel"}
    </Button>
    <Dialog open={prepared !== null} onOpenChange={(open) => { if (!open) setPrepared(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>السجلات المالية</DialogTitle></DialogHeader>
        <p className="break-words text-sm">{prepared?.filename}</p>
        <p className="text-sm text-muted-foreground">{prepared?.count.toLocaleString("ar")} سجل</p>
        <DialogFooter><Button variant="outline" onClick={() => setPrepared(null)}>إلغاء</Button><Button onClick={download}><Download className="ml-2 h-4 w-4" />تنزيل Excel</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}