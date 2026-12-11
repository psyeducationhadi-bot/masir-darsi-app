import {
  AppDatabase,
  ExtraLog,
  PlanItem,
  Student,
  StudyLog,
} from '@/types/planner';

const STORAGE_KEY = 'masir_darsi_db_v1';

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

  return {
    students,
    plans,
    logs,
    extraLogs: [],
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
    return JSON.parse(raw) as AppDatabase;
  } catch {
    return createSeedDatabase();
  }
}

export function saveDB(db: AppDatabase): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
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
  return db;
}

export function addExtraLog(extra: ExtraLog): AppDatabase {
  const db = loadDB();
  db.extraLogs.push(extra);
  saveDB(db);
  return db;
}

export function addStudent(student: Student): AppDatabase {
  const db = loadDB();
  db.students.push(student);
  saveDB(db);
  return db;
}

export function addPlanItems(items: PlanItem[]): AppDatabase {
  const db = loadDB();
  db.plans.push(...items);
  saveDB(db);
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
  return db;
}

export function deletePlanItem(planId: string): AppDatabase {
  const db = loadDB();
  db.plans = db.plans.filter((p) => p.id !== planId);
  db.logs = db.logs.filter((l) => l.planItemId !== planId);
  saveDB(db);
  return db;
}
