import { addDaysISO } from '@/lib/storage';
import { PlanItem, StudyLog } from '@/types/planner';

export interface DueReviewItem {
  intervalDays: 1 | 3 | 7;
  sourceDate: string;
  subject: string;
  topic: string;
}

/**
 * Computes topics that are due for 1-3-7 spaced repetition on `targetDate`.
 * Any `جدید` plan item from 1, 3, or 7 days before `targetDate` that was logged
 * as `done` or `partial` appears in today's review list.
 */
export function getDueReviews(
  studentId: string,
  targetDate: string,
  plans: PlanItem[],
  logs: StudyLog[]
): DueReviewItem[] {
  if (!targetDate) return [];

  const intervals: (1 | 3 | 7)[] = [1, 3, 7];
  const logMap = new Map<string, StudyLog>();
  logs
    .filter((l) => l.studentId === studentId)
    .forEach((l) => logMap.set(l.planItemId, l));

  const due: DueReviewItem[] = [];

  for (const days of intervals) {
    const sourceDate = addDaysISO(targetDate, -days);
    const matchingPlans = plans.filter(
      (p) =>
        p.studentId === studentId &&
        p.date === sourceDate &&
        p.studyType === 'جدید'
    );

    for (const p of matchingPlans) {
      const log = logMap.get(p.id);
      if (log && (log.status === 'done' || log.status === 'partial')) {
        due.push({
          intervalDays: days,
          sourceDate,
          subject: p.subject,
          topic: p.topic,
        });
      }
    }
  }

  return due;
}
