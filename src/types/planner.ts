export type StudyType =
  | 'جدید'
  | 'تثبیت'
  | 'تست'
  | 'تشریحی'
  | 'مرور'
  | 'آزمون';

export type LogStatus = 'done' | 'partial' | 'missed';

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

export interface AppDatabase {
  students: Student[];
  plans: PlanItem[];
  logs: StudyLog[];
  extraLogs: ExtraLog[];
}
