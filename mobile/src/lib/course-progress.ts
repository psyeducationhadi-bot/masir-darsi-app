import seedData from '../data/seed-data.json';
import { getMissedParts } from './missed';
import type { PlanDay } from './plan';
import type { StudyLog } from '@/types/app';

export type LearningBand = 'red' | 'yellow' | 'green' | 'unrated';

export function getCourse(courseId: string) {
  return seedData.courses.find((course) => course.id === courseId);
}

export function courseDisplayName(courseId: string) {
  return getCourse(courseId)?.name ?? 'درس';
}

export function learningBand(score: number): LearningBand {
  if (score >= 8) return 'green';
  if (score >= 6) return 'yellow';
  if (score >= 1) return 'red';
  return 'unrated';
}

export function getLatestPartLogs(studyLogs: StudyLog[]) {
  const latest = new Map<string, StudyLog>();
  for (const log of studyLogs) {
    const key = `${log.dayId}:${log.task}`;
    const previous = latest.get(key);
    if (!previous || previous.createdAt <= log.createdAt) latest.set(key, log);
  }
  return latest;
}

export function getLearningParts(days: PlanDay[], studyLogs: StudyLog[], courseId: string) {
  const course = getCourse(courseId);
  if (!course) return [];
  const latest = getLatestPartLogs(studyLogs);
  const bandOrder: Record<LearningBand, number> = { red: 0, yellow: 1, green: 2, unrated: 3 };

  return days
    .flatMap((day) => day.parts.map((part) => {
      const log = latest.get(`${day.id}:${part.task}`);
      if (part.course !== course.name || !log) return null;
      return {
        key: `${day.id}:${part.task}`,
        dayId: day.id,
        task: part.task,
        dayName: day.dayName,
        persianDate: day.persianDate,
        week: day.week,
        part,
        log,
        band: learningBand(log.understanding),
      };
    }))
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => bandOrder[a.band] - bandOrder[b.band] || a.dayId - b.dayId || a.task - b.task);
}

export function getCourseProgress(days: PlanDay[], studyLogs: StudyLog[], courseId: string, todayIso: string) {
  const course = getCourse(courseId);
  if (!course) return null;
  const logs = studyLogs.filter((log) => log.course === course.name);
  const actualMinutes = logs.reduce((sum, log) => sum + log.durationMinutes, 0);
  const tests = logs.reduce((sum, log) => sum + log.tests, 0);
  const reportedPartKeys = new Set(logs.map((log) => `${log.dayId}:${log.task}`));
  const totalParts = days.reduce((sum, day) => sum + day.parts.filter((part) => part.course === course.name).length, 0);
  const missed = getMissedParts(days, studyLogs, todayIso).filter((item) => item.part.course === course.name);

  return {
    course,
    displayName: course.name,
    totalParts,
    reportedParts: reportedPartKeys.size,
    plannedMinutes: course.plannedMinutes,
    actualMinutes,
    tests,
    missed,
    progress: totalParts > 0 ? reportedPartKeys.size / totalParts : 0,
  };
}
