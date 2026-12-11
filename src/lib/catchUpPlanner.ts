import { addDaysISO } from '@/lib/storage';
import { PlanItem, StudyLog } from '@/types/planner';

/**
 * Finds missed or partial plan items from the past 7 days (excluding targetDate)
 * and builds catch-up PlanItem suggestions for `targetDate`.
 */
export function buildCatchUpSuggestions(
  studentId: string,
  targetDate: string,
  plans: PlanItem[],
  logs: StudyLog[]
): PlanItem[] {
  if (!targetDate) return [];
  const fromDate = addDaysISO(targetDate, -7);

  const logByPlan = new Map<string, StudyLog>();
  logs
    .filter((l) => l.studentId === studentId)
    .forEach((l) => logByPlan.set(l.planItemId, l));

  const missedPlans = plans.filter((p) => {
    if (p.studentId !== studentId) return false;
    if (p.date < fromDate || p.date >= targetDate) return false;
    const log = logByPlan.get(p.id);
    return !log || log.status === 'missed' || log.status === 'partial';
  });

  return missedPlans.slice(0, 4).map((p, idx) => ({
    id: `cu-${Date.now()}-${idx}`,
    studentId,
    date: targetDate,
    timeSlot: 'جبرانی',
    subject: p.subject,
    topic: `جبرانی: ${p.topic || p.subject}`,
    studyType: 'تثبیت',
    plannedMinutes: Math.min(60, p.plannedMinutes),
    targetQuestions: Math.max(10, Math.round(p.targetQuestions * 0.7)),
  }));
}
