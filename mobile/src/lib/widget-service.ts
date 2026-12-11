// Safe import for expo-file-system
let FileSystemModule: typeof import('expo-file-system/legacy') | null = null;
try {
  FileSystemModule = require('expo-file-system/legacy');
} catch {
  FileSystemModule = null;
}

import { daysBetweenIso, faNumber, formatMinutes, persianLongDate, todayIso, weekdayName } from './format';
import { calculateStudyStreak } from './clinical-insights';
import type { PlanDay, PlanPart } from './plan';
import type { PersistedState } from '@/types/app';

export type WidgetSnapshot = {
  lastUpdatedIso: string;
  persianDate: string;
  dayName: string;
  todayPlannedMinutes: number;
  todayDoneMinutes: number;
  todayProgressPercent: number;
  activeExamTitle: string;
  activeExamDaysLeft: number;
  activeExamDatePersian: string;
  pendingReviewsCount: number;
  missedPartsCount: number;
  currentTask: {
    course: string;
    title: string;
    duration: number;
    partIndex: number;
  } | null;
  streakDays: number;
};

function getWidgetUri(): string {
  return `${FileSystemModule?.documentDirectory ?? ''}masir-balini-widget-data.json`;
}

/**
 * Builds a fresh widget data snapshot from the app's current state.
 */
export function buildWidgetSnapshot(
  state: PersistedState,
  days: PlanDay[],
  dueReviewsCount: number,
  missedPartsCount: number,
): WidgetSnapshot {
  const today = todayIso();
  const currentPlanDay = days.find((d) => d.isoDate === today);

  const todayLogs = currentPlanDay ? state.studyLogs.filter((l) => l.dayId === currentPlanDay.id) : [];
  const todayDoneMinutes = todayLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const todayPlannedMinutes = currentPlanDay?.plannedMinutes || 390;
  const progressPercent = Math.min(100, Math.round((todayDoneMinutes / Math.max(1, todayPlannedMinutes)) * 100));

  // Determine active exam countdown
  const activeExam =
    state.examTargets.find((e) => e.id === state.settings.targetExamId) ||
    state.examTargets.find((e) => e.isPrimary) ||
    state.examTargets[0];

  let activeExamTitle = 'کنکور کارشناسی ارشد';
  let activeExamDaysLeft = 0;
  let activeExamDatePersian = '';

  if (activeExam) {
    activeExamTitle = activeExam.title;
    activeExamDaysLeft = Math.max(0, daysBetweenIso(today, activeExam.dateIso));
    activeExamDatePersian = activeExam.persianDate || activeExam.dateIso;
  }

  // Find next uncompleted task for today
  let currentTask: WidgetSnapshot['currentTask'] = null;
  if (currentPlanDay && currentPlanDay.parts.length > 0) {
    const reportedTasks = new Set(todayLogs.map((l) => l.task));
    const nextPart = currentPlanDay.parts.find((p) => !reportedTasks.has(p.task)) || currentPlanDay.parts[0];
    currentTask = {
      course: nextPart.course,
      title: nextPart.title,
      duration: nextPart.duration,
      partIndex: nextPart.task,
    };
  }

  const streakSummary = calculateStudyStreak(state.studyLogs, state.dayDutyMode ?? {}, today);

  return {
    lastUpdatedIso: new Date().toISOString(),
    persianDate: persianLongDate(today),
    dayName: weekdayName(today),
    todayPlannedMinutes,
    todayDoneMinutes,
    todayProgressPercent: progressPercent,
    activeExamTitle,
    activeExamDaysLeft,
    activeExamDatePersian,
    pendingReviewsCount: dueReviewsCount,
    missedPartsCount,
    currentTask,
    streakDays: streakSummary.currentStreak,
  };
}

/**
 * Persists the snapshot to disk and notifies native Android AppWidgetProvider if available.
 */
export async function syncWidgetSnapshot(snapshot: WidgetSnapshot): Promise<boolean> {
  try {
    const json = JSON.stringify(snapshot, null, 2);
    if (FileSystemModule && FileSystemModule.documentDirectory) {
      await FileSystemModule.writeAsStringAsync(getWidgetUri(), json);
    }
    try {
      const { NativeModules } = require('react-native');
      NativeModules?.MasirWidgetBridge?.updateWidgetData?.(JSON.stringify(snapshot));
    } catch {
      // Native bridge optional in web/tests
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the last saved widget snapshot.
 */
export async function loadWidgetSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    if (!FileSystemModule || !FileSystemModule.documentDirectory) return null;
    const uri = getWidgetUri();
    const info = await FileSystemModule.getInfoAsync(uri);
    if (!info.exists) return null;
    const raw = await FileSystemModule.readAsStringAsync(uri);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
