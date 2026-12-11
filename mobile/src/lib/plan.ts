import seedData from '../data/seed-data.json';
import { addDays, daysBetweenIso, persianDateForIso, weekdayName } from './format';
import type { CustomPlanPart } from '@/types/app';

export type RawDay = (typeof seedData.days)[number];
export type PlanPart = RawDay['parts'][number];
export type PlanDay = Omit<RawDay, 'parts'> & {
  parts: PlanPart[];
  isoDate: string;
  persianDate: string;
  dayName: string;
};

export const DEFAULT_START_ISO = seedData.meta.defaultStartIso;
export const TOTAL_DAYS = seedData.meta.totalDays;
export const STUDY_DAYS = seedData.meta.studyDays;

export const KIND_LABEL: Record<string, string> = {
  study: 'مطالعه',
  review: 'مرور',
  practice: 'آزمون',
  catchup: 'جبرانی',
};

/** Binds every plan day to a real calendar date, applying user custom parts if present. Day 1 == startIso. */
export function buildPlan(startIso: string, customPartsMap?: Record<string, CustomPlanPart[]>): PlanDay[] {
  return seedData.days.map((day) => {
    const isoDate = addDays(startIso, day.id - 1);
    const customParts = customPartsMap?.[String(day.id)];
    const parts = (customParts && customParts.length > 0) ? (customParts as PlanPart[]) : day.parts;
    const plannedMinutes = customParts ? parts.reduce((sum, p) => sum + p.duration, 0) : day.plannedMinutes;

    return {
      ...day,
      parts,
      plannedMinutes,
      isoDate,
      persianDate: persianDateForIso(isoDate),
      dayName: weekdayName(isoDate),
    };
  });
}

export function findDayByIso(days: PlanDay[], iso: string) {
  return days.find((day) => day.isoDate === iso);
}

export function getPart(day: PlanDay | undefined, task: number) {
  if (!day) return undefined;
  return day.parts.find((part) => part.task === task) ?? day.parts[0];
}

export function courseOf(name: string) {
  return seedData.courses.find((course) => course.name === name);
}

export function courseColor(name: string, fallback = '#5632D6') {
  return courseOf(name)?.color ?? fallback;
}

/** Parts that must be reported (catch-up placeholders are optional). */
export function isReportable(part: PlanPart) {
  return !(part.kind === 'catchup' && part.duration === 0);
}

export type TodayState =
  | { kind: 'before'; daysUntil: number }
  | { kind: 'running'; day: PlanDay; index: number }
  | { kind: 'after' };

export function getTodayState(days: PlanDay[], today: string): TodayState {
  const first = days[0].isoDate;
  const last = days[days.length - 1].isoDate;
  if (today < first) {
    const [fy, fm, fd] = first.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return { kind: 'before', daysUntil: Math.round((Date.UTC(fy, fm - 1, fd) - Date.UTC(ty, tm - 1, td)) / 86_400_000) };
  }
  if (today > last) return { kind: 'after' };
  const index = days.findIndex((day) => day.isoDate === today);
  return { kind: 'running', day: days[index], index };
}

export function weeklyPlans(days: PlanDay[]) {
  const weeks = new Map<number, PlanDay[]>();
  days.forEach((day) => weeks.set(day.week, [...(weeks.get(day.week) ?? []), day]));
  return [...weeks.entries()].map(([week, list]) => ({
    week,
    days: list,
    plannedMinutes: list.reduce((sum, day) => sum + day.plannedMinutes, 0),
    startIso: list[0].isoDate,
    endIso: list[list.length - 1].isoDate,
  }));
}

export type FloatingPaceInfo = {
  daysLeftToExam: number;
  remainingPlanDays: number;
  compressionRatio: number;
  recommendedDailyMinutes: number;
  status: 'comfortable' | 'standard' | 'accelerated' | 'intensive' | 'exam_day' | 'past';
  message: string;
};

/**
 * Calculates adaptive floating study pace based on candidate's target exam date (e.g. Shahrivar or Esfand).
 */
export function calculateFloatingPace(
  examDateIso: string,
  todayIso: string,
  completedDaysCount: number,
  totalStudyDays: number = STUDY_DAYS,
): FloatingPaceInfo {
  const rawDiff = daysBetweenIso(todayIso, examDateIso);
  const remainingPlanDays = Math.max(0, totalStudyDays - completedDaysCount);

  if (rawDiff < 0) {
    return {
      daysLeftToExam: 0,
      remainingPlanDays,
      compressionRatio: 0,
      recommendedDailyMinutes: 390,
      status: 'past',
      message: 'موعد این آزمون به پایان رسیده است. می‌توانید در تنظیمات آزمون جدیدی تعریف کرده یا تاریخ آن را بروزرسانی فرمایید.',
    };
  }

  if (rawDiff === 0) {
    return {
      daysLeftToExam: 0,
      remainingPlanDays,
      compressionRatio: 1,
      recommendedDailyMinutes: 0,
      status: 'exam_day',
      message: 'امروز روز موعود آزمون است! با آرامش و توکل در جلسه حاضر شوید. موفق باشید.',
    };
  }

  const daysLeftToExam = rawDiff;
  const compressionRatio = Number((remainingPlanDays / daysLeftToExam).toFixed(2));

  // Base daily minutes is ~390 mins (6.5 hours)
  const recommendedDailyMinutes = Math.min(600, Math.max(240, Math.round(390 * compressionRatio)));

  let status: FloatingPaceInfo['status'] = 'standard';
  let message = 'سرعت فعلی کاملاً متناسب با تاریخ آزمون هدف است.';

  if (compressionRatio > 1.3) {
    status = 'intensive';
    message = `تنها ${daysLeftToExam} روز تا آزمون باقی مانده است. برای اتمام سرفصل‌ها روزانه حدود ${Math.round(recommendedDailyMinutes / 60)} ساعت مطالعه فشرده لازم است.`;
  } else if (compressionRatio > 1.05) {
    status = 'accelerated';
    message = `فاصله تا آزمون کمتر از روزهای خام برنامه است. ضریب شتاب ${compressionRatio} برابری پیشنهاد می‌شود.`;
  } else if (compressionRatio < 0.75) {
    status = 'comfortable';
    message = `فرصت کافی تا آزمون در اختیار دارید (${daysLeftToExam} روز). می‌توانید علاوه بر برنامه پایه، تایم بیشتری را به حل تست جامع اختصاص دهید.`;
  }

  return {
    daysLeftToExam,
    remainingPlanDays,
    compressionRatio,
    recommendedDailyMinutes,
    status,
    message,
  };
}
