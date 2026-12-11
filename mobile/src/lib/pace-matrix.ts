import seedData from '../data/seed-data.json';
import type { StudyLog } from '@/types/app';

export type SubjectPace = {
  courseName: string;
  shortName: string;
  color: string;
  totalPages: number;
  totalTests: number;
  totalMinutes: number;
  readingPacePerHour: number; // pages per hour
  testPacePerHour: number; // questions per hour
  secondsPerQuestion: number;
  avgUnderstanding: number;
  benchmarkPagesPerHour: { min: number; max: number };
  benchmarkTestsPerHour: { min: number; max: number };
  status: 'optimal' | 'fast' | 'slow' | 'insufficient_data';
  statusText: string;
};

export type PaceMatrixSummary = {
  overallReadingPace: number; // pages / hr
  overallTestPace: number; // questions / hr
  overallSecondsPerQuestion: number;
  subjects: SubjectPace[];
  highEfficiencyCount: number;
  paceAdvice: string;
};

// Normative benchmark ranges for Master's in Clinical Psychology & Residency exams
export const NORMATIVE_BENCHMARKS: Record<
  string,
  { pagesMin: number; pagesMax: number; testsMin: number; testsMax: number }
> = {
  'روان‌شناسی بالینی': { pagesMin: 9, pagesMax: 13, testsMin: 35, testsMax: 50 },
  'آسیب‌شناسی روانی': { pagesMin: 8, pagesMax: 12, testsMin: 30, testsMax: 45 },
  'روان‌شناسی رشد': { pagesMin: 9, pagesMax: 13, testsMin: 35, testsMax: 50 },
  'روان‌شناسی کودکان استثنایی': { pagesMin: 9, pagesMax: 12, testsMin: 30, testsMax: 45 },
  'متون تخصصی': { pagesMin: 7, pagesMax: 10, testsMin: 30, testsMax: 45 },
  'آمار': { pagesMin: 6, pagesMax: 9, testsMin: 20, testsMax: 35 },
  'فیزیولوژیک و انگیزش': { pagesMin: 8, pagesMax: 11, testsMin: 30, testsMax: 45 },
  'علم‌النفس': { pagesMin: 10, pagesMax: 14, testsMin: 40, testsMax: 55 },
};

/**
 * Calculates study pace matrix across all subjects from actual study logs.
 */
export function calculatePaceMatrix(studyLogs: StudyLog[]): PaceMatrixSummary {
  const totalPages = studyLogs.reduce((sum, log) => sum + log.pages, 0);
  const totalTests = studyLogs.reduce((sum, log) => sum + log.tests, 0);
  const totalMinutes = studyLogs.reduce((sum, log) => sum + log.durationMinutes, 0);

  const overallHours = Math.max(0.1, totalMinutes / 60);
  const overallReadingPace = totalPages > 0 ? Number((totalPages / overallHours).toFixed(1)) : 0;
  const overallTestPace = totalTests > 0 ? Number((totalTests / overallHours).toFixed(1)) : 0;
  const overallSecondsPerQuestion = totalTests > 0 ? Math.round((totalMinutes * 60) / totalTests) : 0;

  const subjects: SubjectPace[] = seedData.courses.map((course) => {
    const courseLogs = studyLogs.filter((log) => log.course === course.name);
    const cPages = courseLogs.reduce((sum, l) => sum + l.pages, 0);
    const cTests = courseLogs.reduce((sum, l) => sum + l.tests, 0);
    const cMinutes = courseLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
    const cHours = Math.max(0.01, cMinutes / 60);

    const cUnderstandings = courseLogs.map((l) => l.understanding).filter((u) => u > 0);
    const avgUnderstanding = cUnderstandings.length
      ? Number((cUnderstandings.reduce((s, u) => s + u, 0) / cUnderstandings.length).toFixed(1))
      : 0;

    const readingPace = cPages > 0 ? Number((cPages / cHours).toFixed(1)) : 0;
    const testPace = cTests > 0 ? Number((cTests / cHours).toFixed(1)) : 0;
    const secPerQ = cTests > 0 ? Math.round((cMinutes * 60) / cTests) : 0;

    const benchmark = NORMATIVE_BENCHMARKS[course.name] ?? {
      pagesMin: 8,
      pagesMax: 12,
      testsMin: 30,
      testsMax: 45,
    };

    let status: SubjectPace['status'] = 'insufficient_data';
    let statusText = 'داده ناکافی';

    if (cMinutes >= 60 && (cPages > 0 || cTests > 0)) {
      if (readingPace > benchmark.pagesMax && avgUnderstanding < 6) {
        status = 'fast';
        statusText = 'تندخوانی با افت درک';
      } else if (readingPace < benchmark.pagesMin && testPace < benchmark.testsMin) {
        status = 'slow';
        statusText = 'سرعت کندتر از استاندارد';
      } else {
        status = 'optimal';
        statusText = 'سرعت و بازدهی متعادل';
      }
    }

    return {
      courseName: course.name,
      shortName: course.shortName,
      color: course.color,
      totalPages: cPages,
      totalTests: cTests,
      totalMinutes: cMinutes,
      readingPacePerHour: readingPace,
      testPacePerHour: testPace,
      secondsPerQuestion: secPerQ,
      avgUnderstanding,
      benchmarkPagesPerHour: { min: benchmark.pagesMin, max: benchmark.pagesMax },
      benchmarkTestsPerHour: { min: benchmark.testsMin, max: benchmark.testsMax },
      status,
      statusText,
    };
  });

  const highEfficiencyCount = subjects.filter((s) => s.status === 'optimal').length;

  let paceAdvice = 'برای تحلیل دقیق‌تر سرعت، حداقل ۲ ساعت مطالعه در هر درس را همراه با تعداد صفحات یا تست ثبت فرمایید.';
  if (totalMinutes > 600) {
    if (overallReadingPace >= 9 && overallReadingPace <= 13) {
      paceAdvice = 'سرعت میانگین مطالعه شما کاملاً منطبق بر الگوی رتبه‌های تک‌رقمی کنکور ارشد است.';
    } else if (overallReadingPace > 13) {
      paceAdvice = 'سرعت مطالعه بالاتر از حد متوسط است؛ مطمئن شوید درک مفهومی و نکات ترکیبی قربانی سرعت نمی‌شود.';
    } else {
      paceAdvice = 'توصیه می‌شود در دروس خواندنی با تکنیک پیش‌خوانی و کاهش حاشیه‌نویسی، سرعت مطالعه را اندکی افزایش دهید.';
    }
  }

  return {
    overallReadingPace,
    overallTestPace,
    overallSecondsPerQuestion,
    subjects,
    highEfficiencyCount,
    paceAdvice,
  };
}
