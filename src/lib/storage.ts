import {
  AppDatabase,
  DailyFeedback,
  ExamResult,
  ExtraLog,
  MistakeNote,
  PlanItem,
  Student,
  StudyLog,
} from '@/types/planner';
import {
  cloudDeletePlan,
  cloudInsertExamResult,
  cloudInsertExtra,
  cloudUpsertFeedback,
  cloudUpsertLog,
  cloudUpsertMistake,
  cloudUpsertPlans,
  cloudUpsertStudent,
  fetchCloudDatabase,
} from '@/lib/supabase';

const STORAGE_KEY = 'masir_darsi_db_v2';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const dt = new Date(baseISO + 'T00:00:00');
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatPersianDate(iso: string): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso + 'T00:00:00');
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(dt);
  } catch {
    return iso;
  }
}

function createSeedDatabase(): AppDatabase {
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const tomorrow = addDaysISO(today, 1);

  const students: Student[] = [
    {
      id: 'std-1',
      fullName: 'میلاد آتشین زر',
      grade: 'یازدهم',
      field: 'انسانی',
      token: 'MILAD-1405',
      createdAt: today,
    },
    {
      id: 'std-2',
      fullName: 'سارا محمدی',
      grade: 'دوازدهم',
      field: 'تجربی',
      token: 'SARA-2026',
      createdAt: today,
    },
  ];

  const plans: PlanItem[] = [
    {
      id: 'p-0',
      studentId: 'std-1',
      date: yesterday,
      timeSlot: '۱۴:۰۰–۱۵:۱۵',
      subject: 'دین و زندگی',
      topic: 'درس ۱: هدایت الهی',
      studyType: 'جدید',
      plannedMinutes: 75,
      targetQuestions: 20,
    },
    {
      id: 'p-1',
      studentId: 'std-1',
      date: today,
      timeSlot: '۱۴:۰۰–۱۵:۱۵',
      subject: 'فلسفه',
      topic: 'درس ۱: چیستی فلسفه',
      studyType: 'جدید',
      plannedMinutes: 75,
      targetQuestions: 25,
    },
    {
      id: 'p-2',
      studentId: 'std-1',
      date: today,
      timeSlot: '۱۵:۳۰–۱۶:۴۵',
      subject: 'ریاضی و آمار',
      topic: 'فصل ۱: آشنایی با منطق',
      studyType: 'تست',
      plannedMinutes: 75,
      targetQuestions: 20,
    },
    {
      id: 'p-3',
      studentId: 'std-1',
      date: today,
      timeSlot: '۱۷:۰۰–۱۸:۱۵',
      subject: 'عربی',
      topic: 'درس ۱: واژه و ترجمه',
      studyType: 'تشریحی',
      plannedMinutes: 75,
      targetQuestions: 25,
    },
    {
      id: 'p-4',
      studentId: 'std-1',
      date: today,
      timeSlot: '۱۹:۰۰–۲۰:۱۵',
      subject: 'جامعه‌شناسی',
      topic: 'درس ۱ و ۲: مرور سریع',
      studyType: 'مرور',
      plannedMinutes: 75,
      targetQuestions: 15,
    },
    {
      id: 'p-5',
      studentId: 'std-1',
      date: tomorrow,
      timeSlot: '۱۴:۰۰–۱۵:۱۵',
      subject: 'علوم و فنون',
      topic: 'درس ۲: عروض و قافیه',
      studyType: 'جدید',
      plannedMinutes: 75,
      targetQuestions: 20,
    },
  ];

  const logs: StudyLog[] = [
    {
      id: 'l-0',
      planItemId: 'p-0',
      studentId: 'std-1',
      date: yesterday,
      status: 'done',
      actualMinutes: 75,
      solvedQuestions: 20,
      correctQuestions: 18,
      scoreOrPercent: '۹۰٪',
      hardestTopic: '',
      notes: 'کامل خوانده شد.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'l-1',
      planItemId: 'p-1',
      studentId: 'std-1',
      date: today,
      status: 'done',
      actualMinutes: 70,
      solvedQuestions: 25,
      correctQuestions: 21,
      scoreOrPercent: '۸۴٪',
      hardestTopic: 'تعریف فلسفه مضاف',
      notes: 'تست‌های علامت‌دار فردا مرور شود.',
      updatedAt: new Date().toISOString(),
    },
  ];

  const mistakes: MistakeNote[] = [
    {
      id: 'mk-1',
      studentId: 'std-1',
      date: today,
      subject: 'فلسفه',
      topic: 'فلسفه اولی و مضاف',
      reason: 'دام تستی',
      level: 'yellow',
      correction: 'تمایز موضوع فلسفه اولی (موجود بما هو موجود) با فلسفه‌های مضاف مرور شود.',
      reviewed: false,
    },
  ];

  return {
    students,
    plans,
    logs,
    extraLogs: [],
    mistakes,
    examResults: [],
    dailyFeedbacks: [],
    counselorPin: '1405',
  };
}

export function loadDB(): AppDatabase {
  if (typeof window === 'undefined') return createSeedDatabase();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as AppDatabase;
    return {
      students: parsed.students || [],
      plans: parsed.plans || [],
      logs: parsed.logs || [],
      extraLogs: parsed.extraLogs || [],
      mistakes: parsed.mistakes || [],
      examResults: parsed.examResults || [],
      dailyFeedbacks: parsed.dailyFeedbacks || [],
      counselorPin: parsed.counselorPin || '1405',
    };
  } catch {
    return createSeedDatabase();
  }
}

export function saveDB(db: AppDatabase): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export async function syncDatabaseFromCloud(): Promise<AppDatabase> {
  const local = loadDB();
  const cloud = await fetchCloudDatabase();
  if (!cloud) return local;

  const merged: AppDatabase = {
    students: cloud.students && cloud.students.length > 0 ? cloud.students : local.students,
    plans: cloud.plans && cloud.plans.length > 0 ? cloud.plans : local.plans,
    logs: cloud.logs && cloud.logs.length > 0 ? cloud.logs : local.logs,
    extraLogs: cloud.extraLogs || local.extraLogs,
    mistakes: cloud.mistakes || local.mistakes,
    examResults: cloud.examResults || local.examResults,
    dailyFeedbacks: cloud.dailyFeedbacks || local.dailyFeedbacks,
    counselorPin: local.counselorPin || '1405',
  };
  saveDB(merged);
  return merged;
}

export function findStudentByToken(token: string): Student | undefined {
  const db = loadDB();
  const clean = token.trim().toUpperCase();
  return db.students.find((s) => s.token.trim().toUpperCase() === clean);
}

export function upsertStudyLog(log: StudyLog): AppDatabase {
  const db = loadDB();
  const idx = db.logs.findIndex((l) => l.planItemId === log.planItemId);
  if (idx >= 0) {
    db.logs[idx] = log;
  } else {
    db.logs.push(log);
  }
  saveDB(db);
  void cloudUpsertLog(log);
  return db;
}

export function addExtraLog(extra: ExtraLog): AppDatabase {
  const db = loadDB();
  db.extraLogs.push(extra);
  saveDB(db);
  void cloudInsertExtra(extra);
  return db;
}

export function addStudent(student: Student): AppDatabase {
  const db = loadDB();
  db.students.push(student);
  saveDB(db);
  void cloudUpsertStudent(student);
  return db;
}

export function addPlanItems(items: PlanItem[]): AppDatabase {
  const db = loadDB();
  db.plans.push(...items);
  saveDB(db);
  void cloudUpsertPlans(items);
  return db;
}

export function updatePlanItem(item: PlanItem): AppDatabase {
  const db = loadDB();
  const idx = db.plans.findIndex((p) => p.id === item.id);
  if (idx >= 0) {
    db.plans[idx] = item;
  } else {
    db.plans.push(item);
  }
  saveDB(db);
  void cloudUpsertPlans([item]);
  return db;
}

export function deletePlanItem(planId: string): AppDatabase {
  const db = loadDB();
  db.plans = db.plans.filter((p) => p.id !== planId);
  db.logs = db.logs.filter((l) => l.planItemId !== planId);
  saveDB(db);
  void cloudDeletePlan(planId);
  return db;
}

export function upsertMistake(mistake: MistakeNote): AppDatabase {
  const db = loadDB();
  const idx = db.mistakes.findIndex((m) => m.id === mistake.id);
  if (idx >= 0) {
    db.mistakes[idx] = mistake;
  } else {
    db.mistakes.unshift(mistake);
  }
  saveDB(db);
  void cloudUpsertMistake(mistake);
  return db;
}

export function setCounselorPin(pin: string): AppDatabase {
  const db = loadDB();
  db.counselorPin = pin.trim() || '1405';
  saveDB(db);
  return db;
}

export function addExamResult(exam: ExamResult): AppDatabase {
  const db = loadDB();
  db.examResults.unshift(exam);
  saveDB(db);
  void cloudInsertExamResult(exam);
  return db;
}

export function upsertDailyFeedback(fb: DailyFeedback): AppDatabase {
  const db = loadDB();
  const idx = db.dailyFeedbacks.findIndex(
    (f) => f.studentId === fb.studentId && f.date === fb.date
  );
  if (idx >= 0) {
    db.dailyFeedbacks[idx] = fb;
  } else {
    db.dailyFeedbacks.push(fb);
  }
  saveDB(db);
  void cloudUpsertFeedback(fb);
  return db;
}
