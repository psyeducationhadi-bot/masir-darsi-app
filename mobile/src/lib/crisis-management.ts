import { addDays, daysBetweenIso } from './format';
import type { ReviewEvent } from './reviews';

export type CrisisSeverity = 'normal' | 'warning' | 'crisis';

export type CrisisStats = {
  severity: CrisisSeverity;
  overdueCount: number;
  criticalOverdueCount: number; // overdue > 7 days
  majorOverdueCount: number;
  totalEstimatedMinutes: number;
  suggestedAction: string;
};

export const DEFAULT_MAJOR_COURSES = [
  'روان‌شناسی بالینی',
  'آسیب‌شناسی روانی',
  'روان‌شناسی رشد',
];

/**
 * Analyzes the candidate's pending spaced reviews and detects backlog crises.
 */
export function calculateCrisisStats(
  events: ReviewEvent[],
  majorCourses: string[] = DEFAULT_MAJOR_COURSES,
): CrisisStats {
  const overdues = events.filter((e) => e.status === 'overdue');
  const count = overdues.length;

  const criticalCount = overdues.filter((e) => e.overdueDays >= 7).length;
  const majorCount = overdues.filter((e) => majorCourses.includes(e.unit.course)).length;
  const estimatedMinutes = count * 15; // standard 15 mins per review

  let severity: CrisisSeverity = 'normal';
  let suggestedAction = 'مرورها در وضعیت مطلوب هستند و طبق برنامه پیش می‌روند.';

  if (count >= 10 || criticalCount >= 4) {
    severity = 'crisis';
    suggestedAction =
      'بحران انباشت مرور فعال شد! پیشنهاد می‌شود با «توزیع هوشمند بحران»، مرورها را در ۵ روز آینده پخش کنید یا از حالت «مرور سریع ۵ دقیقه‌ای» استفاده نمایید.';
  } else if (count >= 4) {
    severity = 'warning';
    suggestedAction =
      'تعداد مرورهای معوق رو به افزایش است. پیش از سنگین‌تر شدن مباحث، اولویت را به مرور دروس ماژور اختصاص دهید.';
  }

  return {
    severity,
    overdueCount: count,
    criticalOverdueCount: criticalCount,
    majorOverdueCount: majorCount,
    totalEstimatedMinutes: estimatedMinutes,
    suggestedAction,
  };
}

/**
 * Distributes overdue reviews evenly across the next `spreadDays` days.
 * Returns an offset mapping (eventKey -> daysOffset) that shifts the due date.
 */
export function generateCrisisSmoothingPlan(
  events: ReviewEvent[],
  todayIso: string,
  spreadDays: number = 5,
  prioritizeMajors: boolean = true,
  majorCourses: string[] = DEFAULT_MAJOR_COURSES,
): Record<string, number> {
  const overdues = events.filter((e) => e.status === 'overdue');
  if (overdues.length === 0) return {};

  // Sort: Majors first, then by earliest due date
  const sorted = [...overdues].sort((a, b) => {
    if (prioritizeMajors) {
      const aIsMajor = majorCourses.includes(a.unit.course) ? 1 : 0;
      const bIsMajor = majorCourses.includes(b.unit.course) ? 1 : 0;
      if (aIsMajor !== bIsMajor) return bIsMajor - aIsMajor;
    }
    return a.dueIso.localeCompare(b.dueIso);
  });

  const offsets: Record<string, number> = {};
  sorted.forEach((event, idx) => {
    // Distribute into bucket 0 .. (spreadDays - 1)
    const targetDayBucket = idx % spreadDays;
    const targetDateIso = addDays(todayIso, targetDayBucket);
    // Number of days to add to the base rawDueIso (not the already-shifted dueIso)
    const originIso = event.rawDueIso || event.dueIso;
    const diff = Math.max(0, daysBetweenIso(originIso, targetDateIso));
    offsets[event.key] = diff;
  });

  return offsets;
}
