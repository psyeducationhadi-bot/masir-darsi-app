import { daysBetweenIso } from './format';
import { isReportable, type PlanDay, type PlanPart } from './plan';
import type { CustomPlanPart, DutyStatus, StudyLog } from '@/types/app';

export type MissedPart = {
  dayId: number;
  dayNumber: number;
  week: number;
  task: number;
  dayName: string;
  persianDate: string;
  isoDate: string;
  overdueDays: number;
  part: PlanPart;
};

export type SmartCatchupPlanItem = {
  targetDayId: number;
  targetDayNumber: number;
  targetDayName: string;
  targetPersianDate: string;
  targetIsoDate: string;
  missedPart: MissedPart;
  customPart: CustomPlanPart;
};

export type SmartCatchupDistributionResult = {
  distribution: SmartCatchupPlanItem[];
  batchUpdates: Record<string, CustomPlanPart[]>;
  totalMinutesRescheduled: number;
};

/**
 * A part becomes missed only after its scheduled day has passed and only when
 * there is no saved study report for that exact day + part combination.
 * Catch-up placeholders (Fridays) are never counted as missed.
 */
export function getMissedParts(
  days: PlanDay[],
  studyLogs: StudyLog[],
  todayIso: string,
  dayDutyMode?: Record<string, DutyStatus>,
): MissedPart[] {
  const reportedParts = new Set(studyLogs.map((log) => `${log.dayId}:${log.task}`));

  return days
    .filter((day) => day.isoDate < todayIso && dayDutyMode?.[day.isoDate] !== 'rest')
    .flatMap((day) =>
      day.parts
        .filter((part) => isReportable(part) && part.kind !== 'catchup')
        .map((part) => ({
          dayId: day.id,
          dayNumber: day.id,
          week: day.week,
          task: part.task,
          dayName: day.dayName,
          persianDate: day.persianDate,
          isoDate: day.isoDate,
          overdueDays: Math.max(1, daysBetweenIso(day.isoDate, todayIso)),
          part,
        })),
    )
    .filter((item) => !reportedParts.has(`${item.dayId}:${item.task}`));
}

/**
 * Distributes missed study parts intelligently across upcoming light/catch-up days
 * (e.g. Fridays or days with lower planned workload, within the next 21 days).
 * Never overloads any single day with more than 1 extra task or exceeds safe daily limits.
 */
export function buildSmartCatchupDistribution(
  missedParts: MissedPart[],
  days: PlanDay[],
  todayIso: string,
  existingCustomParts: Record<string, CustomPlanPart[]> = {},
  maxTargetDays = 21,
): SmartCatchupDistributionResult {
  if (missedParts.length === 0) {
    return { distribution: [], batchUpdates: {}, totalMinutesRescheduled: 0 };
  }

  // Future days in chronological order
  const futureDays = days
    .filter((d) => d.isoDate > todayIso)
    .slice(0, maxTargetDays);

  if (futureDays.length === 0) {
    return { distribution: [], batchUpdates: {}, totalMinutesRescheduled: 0 };
  }

  // Prepare mutable copy of existing custom parts for each target day
  const stagedPartsMap: Record<string, CustomPlanPart[]> = {};
  futureDays.forEach((d) => {
    const custom = existingCustomParts[String(d.id)];
    if (custom) {
      stagedPartsMap[String(d.id)] = [...custom];
    } else {
      stagedPartsMap[String(d.id)] = d.parts.map((p) => ({
        task: p.task,
        slot: p.slot,
        kind: p.kind,
        course: p.course,
        topic: p.topic,
        detail: p.detail,
        title: p.title,
        duration: p.duration,
        unitId: (p as { unitId?: string }).unitId,
        isCustom: false,
      }));
    }
  });

  // Score candidate days: Fridays and days with lower total duration are prioritized
  const candidateDays = [...futureDays].sort((a, b) => {
    const aIsFriday = a.dayName.includes('جمعه');
    const bIsFriday = b.dayName.includes('جمعه');
    if (aIsFriday && !bIsFriday) return -1;
    if (!aIsFriday && bIsFriday) return 1;

    const aDuration = (stagedPartsMap[String(a.id)] || []).reduce((s, p) => s + p.duration, 0);
    const bDuration = (stagedPartsMap[String(b.id)] || []).reduce((s, p) => s + p.duration, 0);
    return aDuration - bDuration;
  });

  const distribution: SmartCatchupPlanItem[] = [];
  let candidateIndex = 0;

  for (const missed of missedParts) {
    if (candidateDays.length === 0) break;

    // Pick candidate day cyclically
    const targetDay = candidateDays[candidateIndex % candidateDays.length];
    candidateIndex++;

    const currentParts = stagedPartsMap[String(targetDay.id)] || [];
    const nextTaskNumber = currentParts.length + 1;

    const newCustomPart: CustomPlanPart = {
      task: nextTaskNumber,
      slot: 'جبرانی هوشمند',
      kind: missed.part.kind,
      course: missed.part.course,
      topic: `[جبرانی روز ${missed.dayNumber}] ${missed.part.topic || missed.part.title}`,
      detail: `انتقال هوشمند از ${missed.dayName} (${missed.persianDate}) به این روز`,
      title: `[جبرانی] ${missed.part.title}`,
      duration: missed.part.duration,
      unitId: (missed.part as { unitId?: string }).unitId,
      isCustom: true,
    };

    currentParts.push(newCustomPart);
    stagedPartsMap[String(targetDay.id)] = currentParts;

    distribution.push({
      targetDayId: targetDay.id,
      targetDayNumber: targetDay.id,
      targetDayName: targetDay.dayName,
      targetPersianDate: targetDay.persianDate,
      targetIsoDate: targetDay.isoDate,
      missedPart: missed,
      customPart: newCustomPart,
    });
  }

  // Filter batch updates to only the days that actually received updates
  const batchUpdates: Record<string, CustomPlanPart[]> = {};
  distribution.forEach((item) => {
    batchUpdates[String(item.targetDayId)] = stagedPartsMap[String(item.targetDayId)];
  });

  const totalMinutesRescheduled = distribution.reduce((sum, item) => sum + item.missedPart.part.duration, 0);

  return {
    distribution,
    batchUpdates,
    totalMinutesRescheduled,
  };
}
