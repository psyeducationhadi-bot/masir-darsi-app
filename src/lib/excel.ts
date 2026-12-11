import * as XLSX from 'xlsx';
import { PlanItem, Student, StudyLog, StudyType } from '@/types/planner';

const VALID_TYPES: StudyType[] = ['جدید', 'تثبیت', 'تست', 'تشریحی', 'مرور', 'آزمون'];

function normalizeStudyType(raw: unknown): StudyType {
  const s = String(raw || '').trim();
  if (VALID_TYPES.includes(s as StudyType)) return s as StudyType;
  return 'جدید';
}

export async function parseScheduleExcel(
  file: File,
  studentId: string
): Promise<PlanItem[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return rows
    .map((row, idx) => {
      const date = String(row['تاریخ'] || row['date'] || '').trim();
      const subject = String(row['درس'] || row['subject'] || '').trim();
      if (!date || !subject) return null;

      return {
        id: `imp-${Date.now()}-${idx}`,
        studentId,
        date,
        timeSlot: String(row['ساعت'] || row['time'] || 'نامشخص').trim(),
        subject,
        topic: String(row['مبحث'] || row['topic'] || '').trim(),
        studyType: normalizeStudyType(row['نوع'] || row['type']),
        plannedMinutes: Number(row['مدت'] || row['دقیقه'] || row['minutes'] || 75) || 75,
        targetQuestions: Number(row['تعداد سوال'] || row['سوال'] || row['questions'] || 20) || 0,
      } satisfies PlanItem;
    })
    .filter((x): x is PlanItem => x !== null);
}

export function downloadScheduleTemplate(baseDateISO: string): void {
  const rows = [
    {
      تاریخ: baseDateISO,
      ساعت: '۱۴:۰۰–۱۵:۱۵',
      درس: 'فلسفه',
      مبحث: 'درس ۱',
      نوع: 'جدید',
      دقیقه: 75,
      'تعداد سوال': 25,
    },
    {
      تاریخ: baseDateISO,
      ساعت: '۱۵:۳۰–۱۶:۴۵',
      درس: 'ریاضی و آمار',
      مبحث: 'فصل ۱ بخش ۱',
      نوع: 'تست',
      دقیقه: 75,
      'تعداد سوال': 20,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'برنامه');
  XLSX.writeFile(wb, 'sample-schedule-template.xlsx');
}

export function exportStudentReportExcel(
  student: Student,
  plans: PlanItem[],
  logs: StudyLog[],
  fromDate: string,
  toDate: string
): void {
  const filteredPlans = plans.filter(
    (p) => p.studentId === student.id && p.date >= fromDate && p.date <= toDate
  );
  const logByPlan = new Map<string, StudyLog>();
  logs
    .filter((l) => l.studentId === student.id)
    .forEach((l) => logByPlan.set(l.planItemId, l));

  const readRows: Record<string, unknown>[] = [];
  const unreadRows: Record<string, unknown>[] = [];

  let totalPlannedMin = 0;
  let totalActualMin = 0;
  let totalTargetQ = 0;
  let totalSolvedQ = 0;

  filteredPlans.forEach((p) => {
    totalPlannedMin += p.plannedMinutes;
    totalTargetQ += p.targetQuestions;
    const log = logByPlan.get(p.id);

    if (log && (log.status === 'done' || log.status === 'partial')) {
      totalActualMin += log.actualMinutes;
      totalSolvedQ += log.solvedQuestions;
      readRows.push({
        تاریخ: p.date,
        ساعت: p.timeSlot,
        درس: p.subject,
        مبحث: p.topic,
        وضعیت: log.status === 'done' ? 'انجام شد' : 'ناقص',
        'دقیقه برنامه‌ریزی': p.plannedMinutes,
        'دقیقه واقعی': log.actualMinutes,
        'سوال هدف': p.targetQuestions,
        'سوال حل‌شده': log.solvedQuestions,
        'درصد/نمره': log.scoreOrPercent || '-',
        'سخت‌ترین مبحث': log.hardestTopic || '-',
        یادداشت: log.notes || '-',
      });
    } else {
      unreadRows.push({
        تاریخ: p.date,
        ساعت: p.timeSlot,
        درس: p.subject,
        مبحث: p.topic,
        نوع: p.studyType,
        'دقیقه برنامه‌ریزی': p.plannedMinutes,
        'سوال هدف': p.targetQuestions,
        وضعیت: log?.status === 'missed' ? 'انجام نشد' : 'ثبت‌نشده',
      });
    }
  });

  const adherence =
    filteredPlans.length > 0
      ? Math.round((readRows.length / filteredPlans.length) * 100)
      : 0;

  const summaryRows = [
    {
      دانش‌آموز: student.fullName,
      پایه: student.grade,
      رشته: student.field,
      'از تاریخ': fromDate,
      'تا تاریخ': toDate,
      'کل نوبت‌ها': filteredPlans.length,
      'خوانده‌ها': readRows.length,
      'نخوانده‌ها': unreadRows.length,
      'درصد پایبندی': `${adherence}%`,
      'ساعت برنامه‌ریزی': (totalPlannedMin / 60).toFixed(1),
      'ساعت واقعی': (totalActualMin / 60).toFixed(1),
      'سوال هدف': totalTargetQ,
      'سوال حل‌شده': totalSolvedQ,
    },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'خلاصه');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(readRows), 'خوانده‌ها');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(unreadRows), 'نخوانده‌ها');
  XLSX.writeFile(wb, `report-${student.fullName}-${fromDate}-to-${toDate}.xlsx`);
}
