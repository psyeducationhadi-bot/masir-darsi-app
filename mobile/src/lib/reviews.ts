import seedData from '../data/seed-data.json';
import { addDays, daysBetweenIso } from './format';
import type { PlanDay } from './plan';
import type { ReviewLog, StudyLog } from '@/types/app';

export type ReviewUnit = (typeof seedData.units)[number];

/** Fixed base spaced-review ladder: right after a topic is read → +1 day, +3 days, +2 weeks, +1 month, +3 months. */
export const REVIEW_STEPS = [
  { step: 1, offset: 1, label: '۱ روز بعد' },
  { step: 2, offset: 3, label: '۳ روز بعد' },
  { step: 3, offset: 14, label: '۲ هفته بعد' },
  { step: 4, offset: 30, label: '۱ ماه بعد' },
  { step: 5, offset: 90, label: '۳ ماه بعد' },
] as const;

export const units: ReviewUnit[] = seedData.units;
const unitById = new Map(units.map((unit) => [unit.id, unit]));
const unitByPart = new Map<string, ReviewUnit>();
units.forEach((unit) => unit.parts.forEach((key) => unitByPart.set(key, unit)));

export function getUnit(id: string | undefined) {
  return id ? unitById.get(id) : undefined;
}

export function unitForPart(dayId: number, task: number) {
  return unitByPart.get(`${dayId}:${task}`);
}

export type ReviewStatus = 'done' | 'overdue' | 'due' | 'upcoming' | 'projected';

export type ReviewEvent = {
  key: string;
  unit: ReviewUnit;
  step: number;
  label: string;
  dueIso: string;
  rawDueIso: string;
  status: ReviewStatus;
  studied: boolean;
  overdueDays: number;
  log?: ReviewLog;
  adjustedByDifficulty?: boolean;
};

function logStudiedIso(log: StudyLog) {
  return log.studiedIso || log.createdAt.slice(0, 10);
}

/** The date the topic was (last) read. Falls back to the planned date until the first report exists. */
export function unitAnchor(unit: ReviewUnit, days: PlanDay[], studyLogs: StudyLog[]) {
  const parts = new Set(unit.parts);
  let latest = '';
  for (const log of studyLogs) {
    if (!parts.has(`${log.dayId}:${log.task}`)) continue;
    const iso = logStudiedIso(log);
    if (iso > latest) latest = iso;
  }
  if (latest) return { iso: latest, studied: true };
  const planned = days.find((day) => day.id === unit.lastDayId);
  return { iso: planned?.isoDate ?? days[0].isoDate, studied: false };
}

/**
 * Builds review events with Confidence & Difficulty Weighted Intervals:
 * If the candidate found a topic 'hard', the next review interval is safely
 * compressed (e.g. 50-60% of normal gap) to reinforce memory before decay occurs.
 */
export function buildReviewEvents(
  days: PlanDay[],
  studyLogs: StudyLog[],
  reviewLogs: ReviewLog[],
  today: string,
  crisisOffsets?: Record<string, number>,
): ReviewEvent[] {
  const doneByKey = new Map<string, ReviewLog>();
  reviewLogs.forEach((log) => doneByKey.set(`${log.unitId}:${log.step}`, log));

  const anchors = new Map<string, { iso: string; studied: boolean }>();
  const events: ReviewEvent[] = [];

  for (const unit of units) {
    const anchor = unitAnchor(unit, days, studyLogs);
    anchors.set(unit.id, anchor);

    let cumulativeOffset = 0;
    let prevStepOffset = 0;

    for (const step of REVIEW_STEPS) {
      const key = `${unit.id}:${step.step}`;
      const baseGap = step.offset - prevStepOffset;
      prevStepOffset = step.offset;

      // Check difficulty of previous review step to dynamically weight interval
      const prevLog = step.step > 1 ? doneByKey.get(`${unit.id}:${step.step - 1}`) : undefined;
      let effectiveGap = baseGap;
      let adjusted = false;

      if (prevLog?.difficulty === 'hard') {
        effectiveGap = Math.max(1, Math.round(baseGap * 0.6));
        adjusted = true;
      } else if (prevLog?.difficulty === 'easy') {
        effectiveGap = Math.round(baseGap * 1.25);
        adjusted = true;
      }

      cumulativeOffset += effectiveGap;

      const rawDueIso = addDays(anchor.iso, cumulativeOffset);
      const offset = crisisOffsets?.[key] ?? 0;
      const dueIso = offset > 0 ? addDays(rawDueIso, offset) : rawDueIso;

      const log = doneByKey.get(key);
      let status: ReviewStatus;
      if (log) status = 'done';
      else if (!anchor.studied) status = 'projected';
      else if (dueIso < today) status = 'overdue';
      else if (dueIso === today) status = 'due';
      else status = 'upcoming';

      events.push({
        key,
        unit,
        step: step.step,
        label: step.label,
        dueIso,
        rawDueIso,
        status,
        studied: anchor.studied,
        overdueDays: status === 'overdue' ? daysBetweenIso(dueIso, today) : 0,
        log,
        adjustedByDifficulty: adjusted,
      });
    }
  }
  return events;
}

export const isActionable = (event: ReviewEvent) => event.status === 'due' || event.status === 'overdue';

/** Reviews to show on a calendar date (today also carries overdue ones). */
export function reviewsForDate(events: ReviewEvent[], iso: string, today: string) {
  return events.filter((event) => {
    if (event.status === 'done') return false;
    if (iso === today) return isActionable(event) || event.dueIso === iso;
    return event.dueIso === iso;
  });
}

export function reviewCountsByDate(events: ReviewEvent[]) {
  const map = new Map<string, number>();
  for (const event of events) {
    if (event.status === 'done') continue;
    map.set(event.dueIso, (map.get(event.dueIso) ?? 0) + 1);
  }
  return map;
}

export function nextStepFor(events: ReviewEvent[], unitId: string) {
  return events.find((event) => event.unit.id === unitId && event.status !== 'done');
}

export type MemoryHealthReport = {
  healthPercent: number;
  status: 'optimal' | 'moderate' | 'critical' | 'unstudied';
  label: string;
  color: string;
  daysSinceLastActivity: number;
};

/**
 * Calculates live Ebbinghaus memory health / retention score (0..100)
 * for a specific study unit based on elapsed time since last study/review,
 * current stability step, and subjective difficulty ratings.
 */
export function calculateUnitMemoryHealth(
  unitId: string,
  events: ReviewEvent[],
  todayIso: string,
): MemoryHealthReport {
  const unitEvents = events.filter((e) => e.unit.id === unitId);
  const doneEvents = unitEvents.filter((e) => e.status === 'done');

  if (!unitEvents[0]?.studied) {
    return {
      healthPercent: 0,
      status: 'unstudied',
      label: 'هنوز مطالعه نشده',
      color: '#9CA3AF',
      daysSinceLastActivity: 0,
    };
  }

  // Base stability from done steps or initial study
  const highestStepDone = doneEvents.length > 0 ? Math.max(...doneEvents.map((e) => e.step)) : 0;
  const stabilityDays = highestStepDone === 0 ? 1 : REVIEW_STEPS[highestStepDone - 1]?.offset || 1;

  // Find last review date or initial anchor date
  const lastLog = doneEvents[doneEvents.length - 1]?.log;
  let lastActionIso = todayIso;
  if (lastLog?.reviewedAt) {
    lastActionIso = lastLog.reviewedAt.slice(0, 10);
  } else if (unitEvents[0]?.rawDueIso) {
    lastActionIso = addDays(unitEvents[0].rawDueIso, -1);
  }

  const daysSinceAction = Math.max(0, daysBetweenIso(lastActionIso, todayIso));

  // Subjective difficulty modifier
  const diffModifier = lastLog?.difficulty === 'hard' ? 0.65 : lastLog?.difficulty === 'easy' ? 1.3 : 1.0;
  const effectiveStability = Math.max(1, stabilityDays * diffModifier);

  // Ebbinghaus exponential decay formula R = e^(-t / S)
  const retention = Math.exp(-daysSinceAction / effectiveStability);
  const healthPercent = Math.max(5, Math.min(100, Math.round(retention * 100)));

  if (healthPercent >= 70) {
    return {
      healthPercent,
      status: 'optimal',
      label: 'تسلط عالی در حافظه',
      color: '#10B981',
      daysSinceLastActivity: daysSinceAction,
    };
  }
  if (healthPercent >= 40) {
    return {
      healthPercent,
      status: 'moderate',
      label: 'نیازمند مرور و بازیابی',
      color: '#F59E0B',
      daysSinceLastActivity: daysSinceAction,
    };
  }
  return {
    healthPercent,
    status: 'critical',
    label: 'خطر فراموشی مبحث',
    color: '#EF4444',
    daysSinceLastActivity: daysSinceAction,
  };
}
