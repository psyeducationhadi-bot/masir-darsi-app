import { PlanItem, Student, StudyLog } from '@/types/planner';

export function openPrintableReport(
  student: Student,
  plans: PlanItem[],
  logs: StudyLog[],
  fromDate: string,
  toDate: string
): void {
  const filtered = plans.filter(
    (p) => p.studentId === student.id && p.date >= fromDate && p.date <= toDate
  );
  const logByPlan = new Map<string, StudyLog>();
  logs
    .filter((l) => l.studentId === student.id)
    .forEach((l) => logByPlan.set(l.planItemId, l));

  let totalActualMin = 0;
  let totalSolvedQ = 0;
  let doneCount = 0;

  const rowsHtml = filtered
    .map((p) => {
      const l = logByPlan.get(p.id);
      if (l && (l.status === 'done' || l.status === 'partial')) {
        totalActualMin += l.actualMinutes;
        totalSolvedQ += l.solvedQuestions;
        doneCount++;
      }
      const statusText = !l
        ? 'ثبت‌نشده'
        : l.status === 'done'
        ? '✅ انجام شد'
        : l.status === 'partial'
        ? '🟡 ناقص'
        : '❌ انجام نشد';
      return `<tr>
        <td>${p.date}</td>
        <td>${p.subject}</td>
        <td>${p.topic}</td>
        <td>${statusText}</td>
        <td>${l ? l.actualMinutes : 0} / ${p.plannedMinutes} د</td>
        <td>${l ? l.solvedQuestions : 0} / ${p.targetQuestions} س</td>
      </tr>`;
    })
    .join('');

  const adherence =
    filtered.length > 0 ? Math.round((doneCount / filtered.length) * 100) : 0;

  const html = `<!doctype html>
  <html lang="fa" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>کارنامهٔ هفتگی ${student.fullName}</title>
    <style>
      body{font-family:Tahoma,sans-serif;padding:24px;color:#111827;line-height:1.7}
      h1{margin:0 0 4px;font-size:20px}
      .meta{color:#4b5563;font-size:13px;margin-bottom:16px}
      .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
      .card{border:1px solid #d1d5db;border-radius:10px;padding:10px;text-align:center}
      .card b{display:block;font-size:18px;margin-top:4px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #d1d5db;padding:7px;text-align:right}
      th{background:#f3f4f6}
      @media print{button{display:none}}
    </style>
  </head>
  <body>
    <button onclick="window.print()" style="padding:8px 16px;margin-bottom:12px;cursor:pointer">🖨️ چاپ / ذخیره PDF</button>
    <h1>کارنامهٔ عملکرد مطالعاتی: ${student.fullName}</h1>
    <div class="meta">پایهٔ ${student.grade} ${student.field} | بازه: ${fromDate} تا ${toDate}</div>
    <div class="cards">
      <div class="card">پایبندی به برنامه<b>${adherence}٪</b></div>
      <div class="card">نوبت‌های انجام‌شده<b>${doneCount} از ${filtered.length}</b></div>
      <div class="card">مجموع مطالعه<b>${(totalActualMin / 60).toFixed(1)} ساعت</b></div>
      <div class="card">تست و سؤال<b>${totalSolvedQ}</b></div>
    </div>
    <table>
      <thead><tr><th>تاریخ</th><th>درس</th><th>مبحث</th><th>وضعیت</th><th>زمان</th><th>سؤال</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </body>
  </html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.write(html);
    w.document.close();
  }
}
