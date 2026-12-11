export type StudyType =
  | 'جدید'
  | 'تثبیت'
  | 'تست'
  | 'تشریحی'
  | 'مرور'
  | 'آزمون';

export type LogStatus = 'done' | 'partial' | 'missed';

export type MistakeLevel = 'red' | 'yellow' | 'green';

export interface Student {
  id: string;
  fullName: string;
  grade: 'دهم' | 'یازدهم' | 'دوازدهم';
  field: 'ریاضی' | 'تجربی' | 'انسانی';
  token: string;
  createdAt: string;
}

export interface PlanItem {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "۱۴:۰۰–۱۵:۱۵"
  subject: string; // e.g. "فلسفه"
  topic: string; // e.g. "درس ۱"
  studyType: StudyType;
  plannedMinutes: number;
  targetQuestions: number;
}

export interface StudyLog {
  id: string;
  planItemId: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  status: LogStatus;
  actualMinutes: number;
  solvedQuestions: number;
  correctQuestions: number;
  scoreOrPercent?: string;
  hardestTopic?: string;
  notes?: string;
  updatedAt: string;
}

export interface ExtraLog {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  subject: string;
  topic: string;
  studyType: StudyType;
  actualMinutes: number;
  solvedQuestions: number;
  notes?: string;
}

export interface MistakeNote {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  subject: string;
  topic: string;
  reason: 'بی‌دقتی' | 'ضعف علمی' | 'کمبود زمان' | 'دام تستی';
  level: MistakeLevel;
  correction: string;
  reviewed: boolean;
}

export interface ExamResult {
  id: string;
  studentId: string;
  examName: string;
  examDate: string; // YYYY-MM-DD
  examType: 'konkur' | 'nahayi';
  taraz: number;
  avgPercent: string;
}

export interface DailyFeedback {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  message: string;
  updatedAt: string;
}

export interface AppDatabase {
  students: Student[];
  plans: PlanItem[];
  logs: StudyLog[];
  extraLogs: ExtraLog[];
  mistakes: MistakeNote[];
  examResults: ExamResult[];
  dailyFeedbacks: DailyFeedback[];
  counselorPin?: string;
}
