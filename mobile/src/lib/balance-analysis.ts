import seedData from '../data/seed-data.json';
import type { StudyLog } from '@/types/app';

export type SubjectBalanceDetail = {
  courseName: string;
  isMajor: boolean;
  minutes: number;
  hours: number;
  percentageOfCategory: number;
  color: string;
};

export type BalanceAnalysisResult = {
  majorMinutes: number;
  minorMinutes: number;
  totalMinutes: number;
  majorHours: number;
  minorHours: number;
  majorPercentage: number;
  minorPercentage: number;
  targetMajorPercentage: number; // e.g. 68%
  targetMinorPercentage: number; // e.g. 32%
  status: 'balanced' | 'major_deficit' | 'minor_deficit' | 'no_data';
  headline: string;
  recommendation: string;
  majorCourses: SubjectBalanceDetail[];
  minorCourses: SubjectBalanceDetail[];
};

export const DEFAULT_MAJOR_NAMES = [
  'روان‌شناسی بالینی',
  'آسیب‌شناسی روانی',
  'روان‌شناسی رشد',
];

export function analyzeMajorMinorBalance(
  studyLogs: StudyLog[],
  customMajorNames: string[] = DEFAULT_MAJOR_NAMES,
): BalanceAnalysisResult {
  const isMajor = (name: string) => customMajorNames.includes(name);

  let majorMinutes = 0;
  let minorMinutes = 0;

  const courseMinutesMap = new Map<string, number>();

  for (const log of studyLogs) {
    const mins = log.durationMinutes || 0;
    if (isMajor(log.course)) {
      majorMinutes += mins;
    } else {
      minorMinutes += mins;
    }
    courseMinutesMap.set(log.course, (courseMinutesMap.get(log.course) ?? 0) + mins);
  }

  const totalMinutes = majorMinutes + minorMinutes;
  const majorPercentage = totalMinutes > 0 ? Math.round((majorMinutes / totalMinutes) * 100) : 0;
  const minorPercentage = totalMinutes > 0 ? Math.round((minorMinutes / totalMinutes) * 100) : 0;

  const targetMajor = 68;
  const targetMinor = 32;

  let status: BalanceAnalysisResult['status'] = 'balanced';
  let headline = 'بالانس طلایی دروس ماژور و مینور';
  let recommendation =
    'توزیع زمانی شما کاملاً با ضرایب آزمون کنکور ارشد و رفرنس‌های بالینی هم‌خوانی دارد. این توازن را تا هفته‌های جمع‌بندی حفظ کنید.';

  if (totalMinutes === 0) {
    status = 'no_data';
    headline = 'هنوز گزارشی ثبت نشده است';
    recommendation = 'با ثبت اولین جلسات مطالعه، بالانس هوشمند دروس ماژور به مینور محاسبه خواهد شد.';
  } else if (majorPercentage < 58) {
    status = 'major_deficit';
    headline = 'هشدار: کم‌توجهی به دروس ماژور (ضرایب بالا)';
    recommendation = `سهم دروس ماژور در حال حاضر ${majorPercentage}٪ است در حالی که سهم مطلوب ۶۵ الی ۷۰ درصد است. برای پیشگیری از افت تراز کل، زمان مطالعه بالینی، آسیب و رشد را افزایش دهید.`;
  } else if (majorPercentage > 82) {
    status = 'minor_deficit';
    headline = 'هشدار: غفلت از دروس رتبه‌ساز مینور';
    recommendation = `سهم دروس ماژور ${majorPercentage}٪ است. فراموش نکنید درصدهای بالای آمار، متون یا فیزیولوژیک برگ برنده رقابت در دانشگاه‌های برتر است.`;
  }

  const majorCourses: SubjectBalanceDetail[] = [];
  const minorCourses: SubjectBalanceDetail[] = [];

  for (const course of seedData.courses) {
    const mins = courseMinutesMap.get(course.name) ?? 0;
    const catTotal = isMajor(course.name) ? majorMinutes : minorMinutes;
    const detail: SubjectBalanceDetail = {
      courseName: course.name,
      isMajor: isMajor(course.name),
      minutes: mins,
      hours: Number((mins / 60).toFixed(1)),
      percentageOfCategory: catTotal > 0 ? Math.round((mins / catTotal) * 100) : 0,
      color: course.color,
    };
    if (detail.isMajor) majorCourses.push(detail);
    else minorCourses.push(detail);
  }

  return {
    majorMinutes,
    minorMinutes,
    totalMinutes,
    majorHours: Number((majorMinutes / 60).toFixed(1)),
    minorHours: Number((minorMinutes / 60).toFixed(1)),
    majorPercentage,
    minorPercentage,
    targetMajorPercentage: targetMajor,
    targetMinorPercentage: targetMinor,
    status,
    headline,
    recommendation,
    majorCourses,
    minorCourses,
  };
}
