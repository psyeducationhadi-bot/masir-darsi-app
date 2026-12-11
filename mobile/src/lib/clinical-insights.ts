import { addDays, daysBetweenIso } from './format';
import { calculateFloatingPace, type PlanDay } from './plan';
import { calculatePaceMatrix } from './pace-matrix';
import { analyzeMajorMinorBalance } from './balance-analysis';
import type { DutyStatus, PersistedState, StudyLog } from '@/types/app';

export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  frozenDaysCount: number;
  todayCompleted: boolean;
  todayDuty: DutyStatus;
};

/**
 * Calculates study streak while honoring hospital duty / off-duty / rest freeze days.
 */
export function calculateStudyStreak(
  studyLogs: StudyLog[],
  dayDutyMode: Record<string, DutyStatus>,
  todayIso: string,
): StreakSummary {
  const loggedDates = new Set(studyLogs.map((l) => l.studiedIso).filter(Boolean));
  const frozenDates = new Set(
    Object.entries(dayDutyMode)
      .filter(([, mode]) => mode === 'on_call' || mode === 'off_duty' || mode === 'rest')
      .map(([dateIso]) => dateIso),
  );

  const todayCompleted = loggedDates.has(todayIso);
  const todayDuty: DutyStatus = dayDutyMode[todayIso] ?? 'normal';

  let currentStreak = 0;
  let frozenDaysCount = 0;

  // Walk backwards starting from today (or yesterday if today isn't logged yet)
  let cursor = todayIso;
  if (!loggedDates.has(cursor) && !frozenDates.has(cursor)) {
    cursor = addDays(todayIso, -1);
  }

  for (let i = 0; i < 365; i++) {
    if (loggedDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    } else if (frozenDates.has(cursor)) {
      frozenDaysCount += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  // Estimate longest streak across all logged/frozen dates
  const allDates = [...new Set([...loggedDates, ...frozenDates])].sort();
  let longest = currentStreak;
  let run = 0;
  let prev = '';
  for (const d of allDates) {
    if (!prev) {
      run = loggedDates.has(d) ? 1 : 0;
    } else {
      const gap = daysBetweenIso(prev, d);
      if (gap === 1) {
        if (loggedDates.has(d)) run += 1;
      } else {
        run = loggedDates.has(d) ? 1 : 0;
      }
    }
    if (run > longest) longest = run;
    prev = d;
  }

  return {
    currentStreak,
    longestStreak: longest,
    frozenDaysCount,
    todayCompleted,
    todayDuty,
  };
}

export type BurnoutReport = {
  level: 'healthy' | 'caution' | 'burnout_risk';
  avgEnergy: number;
  avgMood: number;
  avgFocus: number;
  recentLogsCount: number;
  headline: string;
  recommendation: string;
};

/**
 * Monitors energy, mood, and focus metrics over the last 7 calendar days to catch burnout early.
 */
export function analyzeBurnoutRisk(studyLogs: StudyLog[], todayIso: string): BurnoutReport {
  const cutoff = addDays(todayIso, -6);
  const recent = studyLogs.filter((l) => l.studiedIso >= cutoff && l.studiedIso <= todayIso);

  if (recent.length < 3) {
    return {
      level: 'healthy',
      avgEnergy: 4,
      avgMood: 4,
      avgFocus: 4,
      recentLogsCount: recent.length,
      headline: 'پایش انرژی در حال جمع‌آوری داده',
      recommendation: 'پس از ثبت حداقل ۳ گزارش مطالعه در هفته اخیر، شاخص دقیق فرسودگی محاسبه می‌شود.',
    };
  }

  const avgEnergy = Number((recent.reduce((s, l) => s + l.energy, 0) / recent.length).toFixed(1));
  const avgMood = Number((recent.reduce((s, l) => s + l.mood, 0) / recent.length).toFixed(1));
  const avgFocus = Number((recent.reduce((s, l) => s + l.focus, 0) / recent.length).toFixed(1));
  const composite = (avgEnergy + avgMood + avgFocus) / 3;

  if (composite < 2.6 || (avgEnergy < 2.5 && avgMood < 2.7)) {
    return {
      level: 'burnout_risk',
      avgEnergy,
      avgMood,
      avgFocus,
      recentLogsCount: recent.length,
      headline: 'هشدار فرسودگی و خستگی مفرط (Burnout Risk)',
      recommendation:
        'انرژی و خلق‌وخوی چند روز اخیر شما افت قابل توجهی داشته است. پیشنهاد می‌شود امروز را در وضعیت «روز خانواده و تعطیل» یا استراحت سبک قرار دهید تا بدون عذاب وجدان و با تثبیت استریک، انرژی خود را بازیابی کنید.',
    };
  }

  if (composite < 3.4) {
    return {
      level: 'caution',
      avgEnergy,
      avgMood,
      avgFocus,
      recentLogsCount: recent.length,
      headline: 'نیاز به ریکاوری سبک و تنظیم خواب',
      recommendation:
        'شاخص انرژی و تمرکز کمی افت کرده است؛ بین پارت‌های مطالعه ۱۵ دقیقه استراحت بدون موبایل بگذارید.',
    };
  }

  return {
    level: 'healthy',
    avgEnergy,
    avgMood,
    avgFocus,
    recentLogsCount: recent.length,
    headline: 'وضعیت روانی و انرژی ایده‌آل',
    recommendation: 'تعادل انرژی، تمرکز و حال روحی شما در سطح استاندارد قرار دارد. همین ریتم را حفظ کنید.',
  };
}

export type CopilotInsight = {
  title: string;
  category: 'pace' | 'balance' | 'crisis' | 'errors' | 'burnout';
  severity: 'good' | 'warn' | 'critical';
  body: string;
};

/**
 * Generates actionable rule-based clinical guidance offline without requiring an API key.
 */
export function generateOfflineCopilotAdvice(
  state: PersistedState,
  days: PlanDay[],
  todayIso: string,
  missedCount: number,
  overdueReviewsCount: number,
): CopilotInsight[] {
  const insights: CopilotInsight[] = [];

  const pace = calculatePaceMatrix(state.studyLogs);
  if (state.studyLogs.length > 0) {
    insights.push({
      title: `سرعت مطالعه: ${pace.overallReadingPace} صفحه/ساعت`,
      category: 'pace',
      severity: pace.overallReadingPace > 0 && pace.overallReadingPace < 7 ? 'warn' : 'good',
      body:
        pace.overallReadingPace > 0
          ? `سرعت میانگین شما ${pace.overallReadingPace} صفحه در ساعت و ${pace.overallSecondsPerQuestion} ثانیه برای هر تست است. ${pace.paceAdvice}`
          : 'برای سنجش سرعت مطالعه، هنگام ثبت گزارش‌ها تعداد صفحات و تست‌ها را نیز وارد کنید.',
    });
  }

  const balance = analyzeMajorMinorBalance(state.studyLogs, state.majorCourseIds);
  if (state.studyLogs.length > 0) {
    insights.push({
      title: `توازن دروس ماژور (${balance.majorPercentage}٪) و مینور (${balance.minorPercentage}٪)`,
      category: 'balance',
      severity: balance.status === 'balanced' ? 'good' : 'warn',
      body: `${balance.headline} — ${balance.recommendation}`,
    });
  }

  if (overdueReviewsCount > 0 || missedCount > 0) {
    insights.push({
      title: `هشدار تراکم برنامه (${missedCount} پارت جامانده • ${overdueReviewsCount} مرور معوقه)`,
      category: 'crisis',
      severity: overdueReviewsCount > 12 || missedCount > 10 ? 'critical' : 'warn',
      body: 'از بخش مرورها دکمه «توزیع هوشمند بحران» را بزنید و در پارت‌های جبرانی اولویت را به دروس ماژور (بالینی، آسیب‌شناسی و رشد) بدهید.',
    });
  }

  const openErrors = state.testErrors.filter((e) => e.status !== 'رفع‌شده');
  if (openErrors.length > 0) {
    const courseCounts = new Map<string, number>();
    for (const err of openErrors) {
      courseCounts.set(err.course, (courseCounts.get(err.course) ?? 0) + 1);
    }
    const topWeak = [...courseCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    insights.push({
      title: `نقطه ضعف تستی اصلی: ${topWeak[0]}`,
      category: 'errors',
      severity: openErrors.length > 10 ? 'critical' : 'warn',
      body: `شما ${openErrors.length} تست رفع‌نشده در دفتر خطا دارید که ${topWeak[1]} مورد آن مربوط به درس «${topWeak[0]}» است. کوییز مرور خطاها را اجرا کنید.`,
    });
  }

  const burnout = analyzeBurnoutRisk(state.studyLogs, todayIso);
  insights.push({
    title: burnout.headline,
    category: 'burnout',
    severity: burnout.level === 'burnout_risk' ? 'critical' : burnout.level === 'caution' ? 'warn' : 'good',
    body: burnout.recommendation,
  });

  const activeExam =
    state.examTargets.find((e) => e.id === state.settings.targetExamId) ??
    state.examTargets.find((e) => e.isPrimary) ??
    state.examTargets[0];
  if (activeExam) {
    const completedDays = Object.values(state.dayStatus).filter((s) => s === 'انجام‌شده').length;
    const examPace = calculateFloatingPace(activeExam.dateIso, todayIso, completedDays);
    insights.push({
      title: `مسیر تا ${activeExam.title}`,
      category: 'pace',
      severity: examPace.status === 'intensive' ? 'critical' : examPace.status === 'accelerated' ? 'warn' : 'good',
      body: examPace.message,
    });
  }

  return insights;
}

/**
 * Optional Gemini API call using candidate's personal API key.
 */
export async function askGeminiCopilot(
  apiKey: string,
  userQuestion: string,
  contextSummary: string,
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('لطفاً ابتدا کلید Gemini API خود را در تنظیمات وارد کنید.');
  }

  const systemPrompt =
    'شما یک مشاور و منتور ارشد کنکور روان‌شناسی بالینی و علوم پزشکی هستید. به زبان فارسی روان، دقیق، انگیزشی و کاربردی پاسخ دهید.\n' +
    `خلاصه وضعیت فعلی داوطلب:\n${contextSummary}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: `${systemPrompt}\n\nسوال داوطلب:\n${userQuestion}` }],
        },
      ],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 1024,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`خطای ارتباط با هوش مصنوعی (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!reply) {
    throw new Error('پاسخی از سرویس هوش مصنوعی دریافت نشد.');
  }
  return reply;
}
