'use client';

import { useMemo } from 'react';
import { Flame, Medal } from 'lucide-react';
import { addDaysISO } from '@/lib/storage';
import { StudyLog } from '@/types/planner';

export function StreakBadge({
  studentId,
  todayISO,
  logs,
}: {
  studentId: string;
  todayISO: string;
  logs: StudyLog[];
}) {
  const { streak, badges } = useMemo(() => {
    if (!todayISO) return { streak: 0, badges: [] as string[] };
    const studentLogs = logs.filter(
      (l) =>
        l.studentId === studentId &&
        (l.status === 'done' || l.status === 'partial')
    );

    const activeDates = new Set(studentLogs.map((l) => l.date));
    let count = 0;
    for (let i = 0; i < 60; i++) {
      const d = addDaysISO(todayISO, -i);
      if (activeDates.has(d)) {
        count++;
      } else if (i > 0) {
        break;
      }
    }

    const totalQ = studentLogs.reduce((s, l) => s + l.solvedQuestions, 0);
    const earned: string[] = [];
    if (studentLogs.length >= 1) earned.push('🚀 شروع پرقدرت');
    if (count >= 3) earned.push('🔥 زنجیره ۳ روزه');
    if (count >= 7) earned.push('🏆 قهرمان ۷ روزه');
    if (totalQ >= 100) earned.push('🎯 ۱۰۰+ سؤال حل‌شده');

    return { streak: count, badges: earned };
  }, [studentId, todayISO, logs]);

  return (
    <div className="bg-gradient-to-l from-amber-500 to-orange-500 text-white rounded-xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
          <Flame className="w-5 h-5 text-white" />
        </div>
        <div>
          <div className="text-xs opacity-90">زنجیرهٔ مطالعهٔ متوالی</div>
          <div className="text-base font-black">{streak} روز</div>
        </div>
      </div>

      {badges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {badges.map((b) => (
            <span
              key={b}
              className="text-[11px] font-bold bg-white/20 px-2.5 py-1 rounded-full flex items-center gap-1"
            >
              <Medal className="w-3 h-3" />
              {b}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
