export type ThemeMode = 'system' | 'light' | 'dark';
export type DayCompletion = 'انجام‌نشده' | 'نیمه‌انجام' | 'انجام‌شده';

export type StudyType = 'reading' | 'testing' | 'summary' | 'review' | 'analysis';

export type DutyStatus = 'normal' | 'on_call' | 'off_duty' | 'rest';

export type StudyLog = {
  id: string;
  dayId: number;
  /** 1-based index of the part inside the day's `parts` list. */
  task: number;
  course: string;
  durationMinutes: number;
  pages: number;
  tests: number;
  reviews: number;
  focus: number;
  energy: number;
  mood: number;
  understanding: number;
  note: string;
  createdAt: string;
  /** Calendar day (YYYY-MM-DD) on which the topic was actually read; anchors the spaced reviews. */
  studiedIso: string;
  /** Specific type of study session (reading text, solving tests, summarizing, etc.) */
  studyType?: StudyType;
  /** Pure efficiency score calculated from focus, understanding, and output pace (0..100) */
  efficiency?: number;
};

export type ReviewLog = {
  id: string;
  unitId: string;
  /** 1..5 → +1 day, +3 days, +2 weeks, +1 month, +3 months */
  step: number;
  quality: number;
  correctPercent: number;
  confidence: number;
  difficulty?: 'easy' | 'normal' | 'hard';
  note: string;
  reviewedAt: string;
};

export type TestError = {
  id: string;
  course: string;
  topic: string;
  questionNumber: string;
  errorType: string;
  importance: number;
  rootCause: string;
  correction: string;
  status: 'باز' | 'در حال اصلاح' | 'رفع‌شده';
  createdAt: string;
  /** Permanent local URI for attached photo (e.g. ECG, lab chart, question snapshot). */
  imageUri?: string;
  /** Permanent local URI for recorded audio explanation memo. */
  audioUri?: string;
  /** Number of times correctly answered in the Error Retest Quizzer. */
  quizPassCount?: number;
  lastQuizzedAt?: string;
};

export type ExamTarget = {
  id: string;
  title: string;
  dateIso: string;
  persianDate?: string;
  isPrimary?: boolean;
  notes?: string;
  targetScore?: string;
};

export type CustomPlanPart = {
  task: number;
  slot: string;
  kind: string;
  course: string;
  topic: string;
  detail: string;
  title: string;
  duration: number;
  unitId?: string;
  isCustom?: boolean;
};

export type MockExam = {
  id: string;
  title: string;
  dateIso: string;
  persianDate: string;
  examType: string;
  totalPercent: number;
  taraz: number;
  rankEstimate?: number;
  coursePercents: Record<string, number>;
  note?: string;
  createdAt: string;
};

export type Flashcard = {
  id: string;
  course: string;
  front: string;
  back: string;
  highYield?: boolean;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  dueIso: string;
  lastReviewedAt?: string;
  isBuiltin?: boolean;
};

export type FocusSession = {
  id: string;
  dateIso: string;
  dayId: number;
  task: number;
  plannedMinutes: number;
  actualMinutes: number;
  distractionCount: number;
  ambientSound?: string;
  createdAt: string;
};

export type BrainDumpNote = {
  id: string;
  text: string;
  createdAt: string;
  course?: string;
};

export type NightlyAudioNote = {
  id: string;
  audioUri: string;
  dateIso: string;
  durationSeconds: number;
  note?: string;
  createdAt: string;
};

export type UserSettings = {
  name: string;
  theme: ThemeMode;
  notifications: boolean;
  reviewReminder: boolean;
  notificationTime?: string;
  eveningReminder?: boolean;
  weeklyGoalMinutes: number;
  /** Calendar date (YYYY-MM-DD) of plan day 1. */
  planStartIso: string;
  targetExamId?: string;
  floatingPaceEnabled?: boolean;
  /** Require device biometric/PIN authentication on launch. */
  biometricLock?: boolean;
  /** Keep screen awake while study focus timer runs. */
  keepScreenAwake?: boolean;
  /** Optional user-supplied Gemini API key for AI Study Copilot. */
  geminiApiKey?: string;
  /** Study partner or mentor label/phone/handle for sharing. */
  mentorContact?: string;
  /** High school grade (دهم، یازدهم، دوازدهم) */
  grade?: 'دهم' | 'یازدهم' | 'دوازدهم';
  /** High school field (تجربی، ریاضی، انسانی) */
  field?: 'تجربی' | 'ریاضی' | 'انسانی';
};

export type PersistedState = {
  version: 5;
  settings: UserSettings;
  dayStatus: Record<string, DayCompletion>;
  studyLogs: StudyLog[];
  reviewLogs: ReviewLog[];
  testErrors: TestError[];
  dailyHabits: Record<string, string[]>;
  examTargets: ExamTarget[];
  customPlanParts: Record<string, CustomPlanPart[]>;
  reviewCrisisOffsets: Record<string, number>;
  majorCourseIds: string[];
  dayDutyMode: Record<string, DutyStatus>;
  mockExams: MockExam[];
  flashcards: Flashcard[];
  focusSessions: FocusSession[];
  brainDumpNotes?: BrainDumpNote[];
  nightlyAudioNotes?: NightlyAudioNote[];
  lastSavedAt?: string;
};
