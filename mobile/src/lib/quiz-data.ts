/**
 * quiz-data.ts
 * اطلاعات ابرداده‌ای (metadata) درس‌ها و فصل‌های سوالات.
 * داده‌های سنگین (سوالات) به صورت lazy با require() بارگذاری می‌شوند.
 */

export type QuizQuestion = {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  successRate?: number | null;
  selectedIndex?: number | null;
  chapterId: string;
};

export type QuizChapter = {
  id: string;
  title: string;
  questionCount: number;
  questions: QuizQuestion[];
};

export type QuizCourse = {
  id: string;
  name: string;
  chapters: QuizChapter[];
};

/** Map از نام فایل (بدون پسوند) به نام درس فارسی */
export const QUIZ_COURSE_FILES: { fileName: string; courseName: string; icon: string }[] = [
  { fileName: 'بالینی',                 courseName: 'روان‌شناسی بالینی',           icon: 'psychology' },
  { fileName: 'آسیب_و_کودک',           courseName: 'آسیب‌شناسی و روان‌شناسی کودک', icon: 'child_care' },
  { fileName: 'رشد',                   courseName: 'روان‌شناسی رشد',               icon: 'trending_up' },
  { fileName: 'آمار_و_روش_تحقیق',      courseName: 'آمار و روش تحقیق',             icon: 'bar_chart' },
  { fileName: 'سنجش',                  courseName: 'سنجش و اندازه‌گیری',           icon: 'assessment' },
  { fileName: 'علم النفس',             courseName: 'علم النفس',                   icon: 'menu_book' },
  { fileName: 'فیزیولوژی_انگیزش',      courseName: 'فیزیولوژی و انگیزش',          icon: 'biotech' },
];

/** بارگذاری lazy یک فایل JSON سوالات بر اساس نام فایل */
export function loadQuizCourse(fileName: string): QuizCourse | null {
  try {
    switch (fileName) {
      case 'بالینی':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/بالینی.json') as QuizCourse;
      case 'آسیب_و_کودک':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/آسیب_و_کودک.json') as QuizCourse;
      case 'رشد':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/رشد.json') as QuizCourse;
      case 'آمار_و_روش_تحقیق':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/آمار_و_روش_تحقیق.json') as QuizCourse;
      case 'سنجش':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/سنجش.json') as QuizCourse;
      case 'علم النفس':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/علم النفس.json') as QuizCourse;
      case 'فیزیولوژی_انگیزش':
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('../data/quiz/فیزیولوژی_انگیزش.json') as QuizCourse;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** یافتن فصل‌های مرتبط با یک نام درس (برای لینک از صفحه مرورها) */
export function findChaptersByCourseName(courseName: string): { fileName: string; chapterTitle?: string } | null {
  const found = QUIZ_COURSE_FILES.find(
    (c) => c.courseName === courseName || c.fileName === courseName || courseName.includes(c.fileName),
  );
  return found ? { fileName: found.fileName } : null;
}
