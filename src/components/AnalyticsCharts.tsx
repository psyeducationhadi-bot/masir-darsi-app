'use client';

import { useMemo } from 'react';
import { addDaysISO, formatPersianDate } from '@/lib/storage';
import { ExtraLog, PlanItem, StudyLog } from '@/types/planner';

export function AnalyticsCharts({
  studentId,
  endDate,
  plans,
  logs,
  extraLogs,
}: {
  studentId: string;
  endDate: string;
  plans: PlanItem[];
  logs: StudyLog[];
  extraLogs: ExtraLog[];
}) {
  const daysData = useMemo(() => {
    if (!endDate) return [];
    const arr = [];
    for (let i = -6; i <= 0; i++) {
      const date = addDaysISO(endDate, i);
      const dayPlans = plans.filter(
        (p) => p.studentId === studentId && p.date === date
      );
      const dayLogs = logs.filter(
        (l) => l.studentId === studentId && l.date === date
      );
      const dayExtras = extraLogs.filter(
        (e) => e.studentId === studentId && e.date === date
      );

      const plannedMin = dayPlans.reduce((s, p) => s + p.plannedMinutes, 0);
      const actualMin =
        dayLogs.reduce((s, l) => s + l.actualMinutes, 0) +
        dayExtras.reduce((s, e) => s + e.actualMinutes, 0);

      arr.push({
        date,
        label: formatPersianDate(date).split(' ')[0],
        plannedHours: +(plannedMin / 60).toFixed(1),
        actualHours: +(actualMin / 60).toFixed(1),
      });
    }
    return arr;
  }, [studentId, endDate, plans, logs, extraLogs]);

  const subjectData = useMemo(() => {
    const startDate = addDaysISO(endDate, -6);
    const map = new Map<
      string,
      { minutes: number; questions: number; planned: number }
    >();

    plans
      .filter(
        (p) =>
          p.studentId === studentId && p.date >= startDate && p.date <= endDate
      )
      .forEach((p) => {
        const cur = map.get(p.subject) || { minutes: 0, questions: 0, planned: 0 };
        cur.planned += p.plannedMinutes;
        map.set(p.subject, cur);
      });

    logs
      .filter(
        (l) =>
          l.studentId === studentId && l.date >= startDate && l.date <= endDate
      )
      .forEach((l) => {
        const plan = plans.find((p) => p.id === l.planItemId);
        const subj = plan?.subject || 'سایر';
        const cur = map.get(subj) || { minutes: 0, questions: 0, planned: 0 };
        cur.minutes += l.actualMinutes;
        cur.questions += l.solvedQuestions;
        map.set(subj, cur);
      });

    return Array.from(map.entries()).map(([subject, val]) => ({
      subject,
      ...val,
    }));
  }, [studentId, endDate, plans, logs]);

  const maxHours = Math.max(
    1,
    ...daysData.flatMap((d) => [d.plannedHours, d.actualHours])
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-sm text-slate-900">
            نمودار ساعت مطالعه (۷ روز اخیر)
          </h3>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-slate-300 inline-block" />
              برنامه
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-blue-600 inline-block" />
              واقعی
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
          {daysData.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
              <div className="text-[10px] text-slate-600 font-bold">
                {d.actualHours}س
              </div>
              <div className="w-full flex items-end justify-center gap-1 h-24">
                <div
                  className="w-2.5 bg-slate-200 rounded-t transition-all"
                  style={{
                    height: `${Math.round((d.plannedHours / maxHours) * 100)}%`,
                  }}
                  title={`برنامه: ${d.plannedHours} ساعت`}
                />
                <div
                  className="w-2.5 bg-blue-600 rounded-t transition-all"
                  style={{
                    height: `${Math.round((d.actualHours / maxHours) * 100)}%`,
                  }}
                  title={`واقعی: ${d.actualHours} ساعت`}
                />
              </div>
              <div className="text-[10px] text-slate-500 truncate max-w-full">
                {d.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {subjectData.length > 0 && (
        <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-2.5">
          <h3 className="font-black text-sm text-slate-900">
            تفکیک عملکرد به تفکیک درس (۷ روز اخیر)
          </h3>
          <div className="space-y-2">
            {subjectData.map((s) => {
              const pct =
                s.planned > 0
                  ? Math.min(100, Math.round((s.minutes / s.planned) * 100))
                  : 100;
              return (
                <div key={s.subject} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-slate-800">{s.subject}</span>
                    <span className="text-slate-600">
                      {(s.minutes / 60).toFixed(1)} ساعت • {s.questions} سؤال ({pct}٪)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
