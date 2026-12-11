import * as FileSystem from 'expo-file-system/legacy';
import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { buildBuiltinFlashcards } from '@/data/flashcards-seed';
import seedData from '@/data/seed-data.json';
import { addDays, csvEscape, todayIso } from '@/lib/format';
import { getMissedParts } from '@/lib/missed';
import { cancelAllNotifications, scheduleStudyNotifications } from '@/lib/notifications';
import { DEFAULT_START_ISO, buildPlan } from '@/lib/plan';
import { buildReviewEvents, isActionable } from '@/lib/reviews';
import {
  LEGACY_ARCHIVE_URI,
  MANUAL_BACKUP_URI,
  loadStateDurably,
  persistStateDurably,
} from '@/lib/storage';
import { buildWidgetSnapshot, syncWidgetSnapshot } from '@/lib/widget-service';
import type {
  BrainDumpNote,
  CustomPlanPart,
  DayCompletion,
  DutyStatus,
  ExamTarget,
  Flashcard,
  FocusSession,
  MockExam,
  NightlyAudioNote,
  PersistedState,
  ReviewLog,
  StudyLog,
  TestError,
  UserSettings,
} from '@/types/app';

const defaultExamTargets: ExamTarget[] = [
  {
    id: 'exam-ordibehesht-1406',
    title: 'کنکور کارشناسی ارشد روانشناسی بالینی ۱۴۰۶',
    dateIso: '2027-05-06',
    persianDate: 'پنجشنبه ۱۶ اردیبهشت ۱۴۰۶',
    isPrimary: true,
    notes: 'هدفگذاری رتبه تکرقمی روانشناسی بالینی (وزارت بهداشت و علوم)',
    targetScore: 'میانگین ۷۵٪+',
  },
  {
    id: 'exam-shahrivar',
    title: 'آزمون جامع بالینی و رزیدنتی (شهریور)',
    dateIso: '2027-08-27',
    persianDate: 'پنجشنبه ۴ شهریور ۱۴۰۶',
    isPrimary: false,
    notes: 'آزمون جامع علوم پزشکی و رزیدنتی بالینی',
    targetScore: 'تراز بالای ۶۸۰',
  },
];

const defaultMajorCourses = ['روان‌شناسی بالینی', 'آسیب‌شناسی روانی', 'روان‌شناسی رشد'];

const initialState: PersistedState = {
  version: 5,
  settings: {
    name: 'دانشجوی پرتلاش',
    theme: 'system',
    notifications: true,
    reviewReminder: true,
    notificationTime: '08:30',
    eveningReminder: true,
    weeklyGoalMinutes: 2340,
    planStartIso: DEFAULT_START_ISO,
    targetExamId: 'exam-ordibehesht-1406',
    floatingPaceEnabled: true,
    biometricLock: false,
    keepScreenAwake: true,
    geminiApiKey: '',
    mentorContact: '',
  },
  dayStatus: {},
  studyLogs: [],
  reviewLogs: [],
  testErrors: [],
  dailyHabits: {},
  examTargets: defaultExamTargets,
  customPlanParts: {},
  reviewCrisisOffsets: {},
  majorCourseIds: defaultMajorCourses,
  dayDutyMode: {},
  mockExams: [],
  flashcards: buildBuiltinFlashcards(todayIso()),
  focusSessions: [],
  brainDumpNotes: [],
  nightlyAudioNotes: [],
};

type AppStateContextValue = {
  state: PersistedState;
  ready: boolean;
  storageSource: string;
  saveStudyLog: (log: Omit<StudyLog, 'id' | 'createdAt' | 'studiedIso'> & { studiedIso?: string }) => Promise<void>;
  saveReviewLog: (log: Omit<ReviewLog, 'id' | 'reviewedAt'>) => Promise<void>;
  updateSettings: (settings: Partial<UserSettings>) => Promise<void>;
  addTestError: (error: Omit<TestError, 'id' | 'createdAt'>) => Promise<void>;
  updateTestErrorStatus: (id: string, status: TestError['status']) => Promise<void>;
  markErrorQuizResult: (id: string, passed: boolean) => Promise<void>;
  toggleDailyHabit: (date: string, habitId: string) => Promise<void>;
  createBackup: () => Promise<string>;
  restoreBackup: () => Promise<boolean>;
  importBackupJson: (rawJson: string) => Promise<boolean>;
  resetData: () => Promise<void>;
  exportCsv: () => string;
  // Custom Exam Targets
  addExamTarget: (exam: Omit<ExamTarget, 'id'>) => Promise<void>;
  updateExamTarget: (id: string, updates: Partial<ExamTarget>) => Promise<void>;
  deleteExamTarget: (id: string) => Promise<void>;
  setPrimaryExamTarget: (id: string) => Promise<void>;
  // Custom Plan Days & Duty Shifts
  saveCustomDayParts: (dayId: number, parts: CustomPlanPart[]) => Promise<void>;
  saveBatchCustomDayParts: (updates: Record<string, CustomPlanPart[]>) => Promise<void>;
  resetDayParts: (dayId: number) => Promise<void>;
  setDayDutyMode: (isoDate: string, mode: DutyStatus, shiftDayId?: number) => Promise<number>;
  // Review Crisis Management
  applyCrisisOffsets: (offsets: Record<string, number>) => Promise<void>;
  clearCrisisOffsets: () => Promise<void>;
  // Major/Minor Balance Settings
  toggleMajorCourse: (courseName: string) => Promise<void>;
  // Mock Exams
  addMockExam: (exam: Omit<MockExam, 'id' | 'createdAt'>) => Promise<void>;
  deleteMockExam: (id: string) => Promise<void>;
  // Flashcards (SM-2)
  addFlashcard: (card: Pick<Flashcard, 'course' | 'front' | 'back' | 'highYield'>) => Promise<void>;
  reviewFlashcard: (id: string, quality: 0 | 3 | 4 | 5) => Promise<void>;
  deleteFlashcard: (id: string) => Promise<void>;
  // Focus Sessions
  addFocusSession: (session: Omit<FocusSession, 'id' | 'createdAt'>) => Promise<void>;
  // Brain-Dump Notes during Focus
  addBrainDumpNote: (text: string, course?: string) => Promise<void>;
  deleteBrainDumpNote: (id: string) => Promise<void>;
  // Nightly 30-Second Audio Reflection
  addNightlyAudioNote: (note: Omit<NightlyAudioNote, 'id' | 'createdAt'>) => Promise<void>;
  deleteNightlyAudioNote: (id: string) => Promise<void>;
};

const AppStateContext = createContext<AppStateContextValue | null>(null);

function deriveDayStatus(studyLogs: StudyLog[], customPartsMap?: Record<string, CustomPlanPart[]>): Record<string, DayCompletion> {
  const result: Record<string, DayCompletion> = {};
  for (const day of seedData.days) {
    const logs = studyLogs.filter((item) => item.dayId === day.id);
    if (logs.length === 0) continue;
    const total = logs.reduce((sum, item) => sum + item.durationMinutes, 0);
    const customParts = customPartsMap?.[String(day.id)];
    const plannedMinutes = customParts ? customParts.reduce((s, p) => s + p.duration, 0) : day.plannedMinutes;

    if (plannedMinutes === 0) {
      result[String(day.id)] = 'انجام‌شده';
      continue;
    }

    result[String(day.id)] =
      total >= plannedMinutes * 0.9
        ? 'انجام‌شده'
        : total >= plannedMinutes * 0.4
          ? 'نیمه‌انجام'
          : 'انجام‌نشده';
  }
  return result;
}

function mergeFlashcards(existing: Flashcard[] | undefined, today: string): Flashcard[] {
  const builtins = buildBuiltinFlashcards(today);
  if (!existing || existing.length === 0) return builtins;
  const existingIds = new Set(existing.map((c) => c.id));
  const missingBuiltins = builtins.filter((b) => !existingIds.has(b.id));
  return [...existing, ...missingBuiltins];
}

function normalizeState(value: Partial<PersistedState> & { version?: number }): PersistedState {
  const today = todayIso();
  const rawStudyLogs = Array.isArray(value.studyLogs) ? value.studyLogs : [];
  const studyLogs: StudyLog[] = rawStudyLogs.map((log) => ({
    ...log,
    understanding: Number.isFinite(log.understanding)
      ? Math.max(1, Math.min(10, Math.round(log.understanding)))
      : 0,
    studiedIso: log.studiedIso || String(log.createdAt ?? '').slice(0, 10) || today,
    studyType: log.studyType ?? 'reading',
    efficiency:
      log.efficiency ??
      Math.min(
        100,
        Math.round((log.focus / 5) * 30 + (Math.max(1, log.understanding) / 10) * 40 + (log.energy / 5) * 30),
      ),
  }));

  const settings: UserSettings = { ...initialState.settings, ...(value.settings ?? {}) };

  const customPlanParts = value.customPlanParts ?? {};
  let examTargets =
    Array.isArray(value.examTargets) && value.examTargets.length > 0
      ? value.examTargets
      : defaultExamTargets;

  // Migrate or update any existing exam-esfand or legacy default target to 16 Ordibehesht 1406
  examTargets = examTargets.map((target) => {
    if (target.id === 'exam-esfand' || (target.isPrimary && target.dateIso === '2027-02-26')) {
      return {
        ...target,
        id: 'exam-ordibehesht-1406',
        title: 'کنکور کارشناسی ارشد روانشناسی بالینی ۱۴۰۶',
        dateIso: '2027-05-06',
        persianDate: 'پنجشنبه ۱۶ اردیبهشت ۱۴۰۶',
        isPrimary: true,
        notes: 'هدفگذاری رتبه تکرقمی روانشناسی بالینی (وزارت بهداشت و علوم)',
      };
    }
    return target;
  });

  if (!examTargets.some((e) => e.isPrimary) && examTargets.length > 0) {
    examTargets[0].isPrimary = true;
  }

  if (settings.targetExamId === 'exam-esfand' || !settings.targetExamId) {
    settings.targetExamId = 'exam-ordibehesht-1406';
  }

  const majorCourseIds =
    value.majorCourseIds && value.majorCourseIds.length > 0 ? value.majorCourseIds : defaultMajorCourses;
  const reviewCrisisOffsets = value.reviewCrisisOffsets ?? {};
  const reviewLogs: ReviewLog[] = Array.isArray(value.reviewLogs) ? value.reviewLogs : [];
  const testErrors: TestError[] = Array.isArray(value.testErrors) ? value.testErrors : [];

  return {
    ...initialState,
    ...value,
    settings,
    dayStatus: deriveDayStatus(studyLogs, customPlanParts),
    studyLogs,
    reviewLogs,
    testErrors,
    dailyHabits: value.dailyHabits ?? {},
    examTargets,
    customPlanParts,
    reviewCrisisOffsets,
    majorCourseIds,
    dayDutyMode: value.dayDutyMode ?? {},
    mockExams: value.mockExams ?? [],
    flashcards: mergeFlashcards(value.flashcards, today),
    focusSessions: value.focusSessions ?? [],
    brainDumpNotes: value.brainDumpNotes ?? [],
    nightlyAudioNotes: value.nightlyAudioNotes ?? [],
    version: 5,
  };
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(initialState);
  const [ready, setReady] = useState(false);
  const [storageSource, setStorageSource] = useState<string>('sqlite');

  // Synchronous latest state ref + sequential commit queue prevent race conditions and data loss
  const stateRef = useRef<PersistedState>(initialState);
  const commitQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const loaded = await loadStateDurably();
        if (loaded.source !== 'fresh' && (loaded.parsed.version ?? 0) < 5 && loaded.raw && FileSystem.documentDirectory) {
          try {
            await FileSystem.writeAsStringAsync(LEGACY_ARCHIVE_URI, loaded.raw);
          } catch {
            // archiving is best effort
          }
        }
        const normalized = normalizeState(loaded.parsed);
        stateRef.current = normalized;
        if (active) {
          setState(normalized);
          setStorageSource(loaded.source === 'fresh' ? 'sqlite' : loaded.source);
        }

        // Ensure durable mirror in SQLite WAL if loaded from JSON/backup or fresh install
        if (loaded.source !== 'sqlite') {
          await persistStateDurably(normalized);
        }
      } catch {
        stateRef.current = initialState;
        if (active) setState(initialState);
      } finally {
        if (active) setReady(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const syncWidget = useCallback((nextState: PersistedState) => {
    try {
      const today = todayIso();
      const planDays = buildPlan(nextState.settings.planStartIso, nextState.customPlanParts);
      const events = buildReviewEvents(
        planDays,
        nextState.studyLogs,
        nextState.reviewLogs,
        today,
        nextState.reviewCrisisOffsets,
      );
      const dueCount = events.filter(isActionable).length;
      const missedCount = getMissedParts(planDays, nextState.studyLogs, today).length;
      const snapshot = buildWidgetSnapshot(nextState, planDays, dueCount, missedCount);
      void syncWidgetSnapshot(snapshot);
    } catch {
      // widget sync is best-effort
    }
  }, []);

  const commit = useCallback(
    async (updater: (previous: PersistedState) => PersistedState): Promise<void> => {
      const task = commitQueueRef.current.then(async () => {
        const nextBase = updater(stateRef.current);
        const nowIso = new Date().toISOString();
        const nextState: PersistedState = { ...nextBase, lastSavedAt: nowIso };
        stateRef.current = nextState;
        setState(nextState);
        await persistStateDurably(nextState);
        syncWidget(nextState);
      });
      commitQueueRef.current = task.catch(() => {});
      return task;
    },
    [syncWidget],
  );

  const saveStudyLog = useCallback(
    async (input: Omit<StudyLog, 'id' | 'createdAt' | 'studiedIso'> & { studiedIso?: string }) => {
      const studiedIso = input.studiedIso || todayIso();
      const eff =
        input.efficiency ??
        Math.min(
          100,
          Math.round(
            (input.focus / 5) * 30 +
              ((input.understanding || 7) / 10) * 40 +
              (input.energy / 5) * 15 +
              (input.mood / 5) * 15,
          ),
        );

      const log: StudyLog = {
        ...input,
        studiedIso,
        studyType: input.studyType ?? 'reading',
        efficiency: eff,
        id: `study-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
      };

      await commit((previous) => {
        const customParts = previous.customPlanParts[String(input.dayId)];
        const day = seedData.days.find((item) => item.id === input.dayId);
        const planned = customParts
          ? customParts.reduce((s, p) => s + p.duration, 0)
          : (day?.plannedMinutes || 240);

        const previousMinutes = previous.studyLogs
          .filter((item) => item.dayId === input.dayId)
          .reduce((sum, item) => sum + item.durationMinutes, 0);
        const total = previousMinutes + input.durationMinutes;

        const status: DayCompletion =
          planned === 0 || total >= planned * 0.9
            ? 'انجام‌شده'
            : total >= planned * 0.4
              ? 'نیمه‌انجام'
              : 'انجام‌نشده';

        return {
          ...previous,
          studyLogs: [...previous.studyLogs, log],
          dayStatus: { ...previous.dayStatus, [String(input.dayId)]: status },
        };
      });
    },
    [commit],
  );

  const saveReviewLog = useCallback(
    async (input: Omit<ReviewLog, 'id' | 'reviewedAt'>) => {
      const log: ReviewLog = {
        ...input,
        id: `review-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        reviewedAt: new Date().toISOString(),
      };
      await commit((previous) => ({ ...previous, reviewLogs: [...previous.reviewLogs, log] }));
    },
    [commit],
  );

  const updateSettings = useCallback(
    async (settings: Partial<UserSettings>) => {
      await commit((previous) => {
        const nextSettings = { ...previous.settings, ...settings };
        if (nextSettings.notifications) {
          const [h, m] = (nextSettings.notificationTime || '08:30').split(':').map(Number);
          void scheduleStudyNotifications({
            morningHour: h,
            morningMinute: m,
            enableMorning: true,
            enableEvening: nextSettings.eveningReminder !== false,
            studentName: nextSettings.name,
          });
        } else if (settings.notifications === false) {
          void cancelAllNotifications();
        }
        return {
          ...previous,
          settings: nextSettings,
        };
      });
    },
    [commit],
  );

  const addTestError = useCallback(
    async (input: Omit<TestError, 'id' | 'createdAt'>) => {
      const error: TestError = {
        ...input,
        quizPassCount: input.quizPassCount ?? 0,
        id: `error-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
      };
      await commit((previous) => ({ ...previous, testErrors: [error, ...previous.testErrors] }));
    },
    [commit],
  );

  const updateTestErrorStatus = useCallback(
    async (id: string, status: TestError['status']) => {
      await commit((previous) => ({
        ...previous,
        testErrors: previous.testErrors.map((item) => (item.id === id ? { ...item, status } : item)),
      }));
    },
    [commit],
  );

  const markErrorQuizResult = useCallback(
    async (id: string, passed: boolean) => {
      const nowIso = new Date().toISOString();
      await commit((previous) => ({
        ...previous,
        testErrors: previous.testErrors.map((item) => {
          if (item.id !== id) return item;
          const nextPasses = passed ? (item.quizPassCount ?? 0) + 1 : 0;
          const nextStatus: TestError['status'] = passed
            ? nextPasses >= 2
              ? 'رفع‌شده'
              : 'در حال اصلاح'
            : 'باز';
          return {
            ...item,
            quizPassCount: nextPasses,
            lastQuizzedAt: nowIso,
            status: nextStatus,
          };
        }),
      }));
    },
    [commit],
  );

  const toggleDailyHabit = useCallback(
    async (date: string, habitId: string) => {
      await commit((previous) => {
        const existing = previous.dailyHabits[date] ?? [];
        const next = existing.includes(habitId)
          ? existing.filter((item) => item !== habitId)
          : [...existing, habitId];
        return {
          ...previous,
          dailyHabits: { ...previous.dailyHabits, [date]: next },
        };
      });
    },
    [commit],
  );

  const createBackup = useCallback(async () => {
    if (!FileSystem.documentDirectory) throw new Error('فضای ذخیره‌سازی در دسترس نیست.');
    const payload = JSON.stringify(stateRef.current, null, 2);
    await FileSystem.writeAsStringAsync(MANUAL_BACKUP_URI, payload);
    return MANUAL_BACKUP_URI;
  }, []);

  const importBackupJson = useCallback(
    async (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<PersistedState> & { version?: number };
        if (!parsed || typeof parsed !== 'object') return false;
        if (!Array.isArray(parsed.studyLogs) && !parsed.settings && !Array.isArray(parsed.testErrors)) {
          return false;
        }
        const restored = normalizeState(parsed);
        await commit(() => restored);
        return true;
      } catch {
        return false;
      }
    },
    [commit],
  );

  const restoreBackup = useCallback(async () => {
    if (!FileSystem.documentDirectory) return false;
    const info = await FileSystem.getInfoAsync(MANUAL_BACKUP_URI);
    if (!info.exists) return false;
    const raw = await FileSystem.readAsStringAsync(MANUAL_BACKUP_URI);
    return importBackupJson(raw);
  }, [importBackupJson]);

  const resetData = useCallback(async () => {
    await commit(() => ({
      ...initialState,
      flashcards: buildBuiltinFlashcards(todayIso()),
    }));
  }, [commit]);

  // Exam Targets management
  const addExamTarget = useCallback(
    async (exam: Omit<ExamTarget, 'id'>) => {
      const newExam: ExamTarget = {
        ...exam,
        id: `exam-${Date.now()}`,
      };
      await commit((previous) => ({
        ...previous,
        examTargets: [...previous.examTargets, newExam],
      }));
    },
    [commit],
  );

  const updateExamTarget = useCallback(
    async (id: string, updates: Partial<ExamTarget>) => {
      await commit((previous) => ({
        ...previous,
        examTargets: previous.examTargets.map((e) => (e.id === id ? { ...e, ...updates } : e)),
      }));
    },
    [commit],
  );

  const deleteExamTarget = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        examTargets: previous.examTargets.filter((e) => e.id !== id),
      }));
    },
    [commit],
  );

  const setPrimaryExamTarget = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        settings: { ...previous.settings, targetExamId: id },
        examTargets: previous.examTargets.map((e) => ({ ...e, isPrimary: e.id === id })),
      }));
    },
    [commit],
  );

  // Custom Plan Parts management
  const saveCustomDayParts = useCallback(
    async (dayId: number, parts: CustomPlanPart[]) => {
      await commit((previous) => {
        const nextCustomParts = {
          ...previous.customPlanParts,
          [String(dayId)]: parts,
        };
        const nextDayStatus = deriveDayStatus(previous.studyLogs, nextCustomParts);
        return {
          ...previous,
          customPlanParts: nextCustomParts,
          dayStatus: nextDayStatus,
        };
      });
    },
    [commit],
  );

  const saveBatchCustomDayParts = useCallback(
    async (updates: Record<string, CustomPlanPart[]>) => {
      await commit((previous) => {
        const nextCustomParts = {
          ...previous.customPlanParts,
          ...updates,
        };
        const nextDayStatus = deriveDayStatus(previous.studyLogs, nextCustomParts);
        return {
          ...previous,
          customPlanParts: nextCustomParts,
          dayStatus: nextDayStatus,
        };
      });
    },
    [commit],
  );

  const resetDayParts = useCallback(
    async (dayId: number) => {
      await commit((previous) => {
        const nextCustomParts = { ...previous.customPlanParts };
        delete nextCustomParts[String(dayId)];
        const nextDayStatus = deriveDayStatus(previous.studyLogs, nextCustomParts);
        return {
          ...previous,
          customPlanParts: nextCustomParts,
          dayStatus: nextDayStatus,
        };
      });
    },
    [commit],
  );

  // Day Status Mode (School/Teaching, Family/Holiday, Full-Time Study)
  // Preserves study streaks without guilt, strictly keeping the 114-day schedule intact without any automatic shifting
  const setDayDutyMode = useCallback(
    async (isoDate: string, mode: DutyStatus, _shiftDayId?: number): Promise<number> => {
      await commit((previous) => {
        const nextDutyMode = { ...previous.dayDutyMode, [isoDate]: mode };
        return {
          ...previous,
          dayDutyMode: nextDutyMode,
        };
      });
      return 0;
    },
    [commit],
  );

  // Review Crisis Management
  const applyCrisisOffsets = useCallback(
    async (offsets: Record<string, number>) => {
      await commit((previous) => ({
        ...previous,
        reviewCrisisOffsets: {
          ...previous.reviewCrisisOffsets,
          ...offsets,
        },
      }));
    },
    [commit],
  );

  const clearCrisisOffsets = useCallback(async () => {
    await commit((previous) => ({
      ...previous,
      reviewCrisisOffsets: {},
    }));
  }, [commit]);

  // Major/Minor balance toggle
  const toggleMajorCourse = useCallback(
    async (courseName: string) => {
      await commit((previous) => {
        const current = previous.majorCourseIds || defaultMajorCourses;
        const next = current.includes(courseName)
          ? current.filter((c) => c !== courseName)
          : [...current, courseName];
        return {
          ...previous,
          majorCourseIds: next,
        };
      });
    },
    [commit],
  );

  // Mock Exams
  const addMockExam = useCallback(
    async (exam: Omit<MockExam, 'id' | 'createdAt'>) => {
      const record: MockExam = {
        ...exam,
        id: `mock-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
      };
      await commit((previous) => ({
        ...previous,
        mockExams: [record, ...previous.mockExams],
      }));
    },
    [commit],
  );

  const deleteMockExam = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        mockExams: previous.mockExams.filter((m) => m.id !== id),
      }));
    },
    [commit],
  );

  // Flashcards (SM-2 Adaptive Spacing)
  const addFlashcard = useCallback(
    async (card: Pick<Flashcard, 'course' | 'front' | 'back' | 'highYield'>) => {
      const newCard: Flashcard = {
        ...card,
        id: `fc-user-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        dueIso: todayIso(),
        isBuiltin: false,
      };
      await commit((previous) => ({
        ...previous,
        flashcards: [newCard, ...previous.flashcards],
      }));
    },
    [commit],
  );

  const reviewFlashcard = useCallback(
    async (id: string, quality: 0 | 3 | 4 | 5) => {
      const today = todayIso();
      const nowIso = new Date().toISOString();
      await commit((previous) => ({
        ...previous,
        flashcards: previous.flashcards.map((card) => {
          if (card.id !== id) return card;
          let reps = card.repetitions;
          let interval = card.intervalDays;
          let ef = card.easeFactor;

          if (quality < 3) {
            reps = 0;
            interval = 1;
          } else {
            if (reps === 0) interval = 1;
            else if (reps === 1) interval = 3;
            else interval = Math.max(1, Math.round(interval * ef));
            reps += 1;
          }
          ef = Math.max(1.3, Number((ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)));
          return {
            ...card,
            repetitions: reps,
            intervalDays: interval,
            easeFactor: ef,
            dueIso: addDays(today, interval),
            lastReviewedAt: nowIso,
          };
        }),
      }));
    },
    [commit],
  );

  const deleteFlashcard = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        flashcards: previous.flashcards.filter((c) => c.id !== id),
      }));
    },
    [commit],
  );

  // Focus Sessions
  const addFocusSession = useCallback(
    async (session: Omit<FocusSession, 'id' | 'createdAt'>) => {
      const rec: FocusSession = {
        ...session,
        id: `focus-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
      };
      await commit((previous) => ({
        ...previous,
        focusSessions: [rec, ...previous.focusSessions],
      }));
    },
    [commit],
  );

  // Brain Dump Notes
  const addBrainDumpNote = useCallback(
    async (text: string, course?: string) => {
      if (!text.trim()) return;
      const note: BrainDumpNote = {
        id: `bd-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        text: text.trim(),
        course,
        createdAt: new Date().toISOString(),
      };
      await commit((previous) => ({
        ...previous,
        brainDumpNotes: [note, ...(previous.brainDumpNotes ?? [])],
      }));
    },
    [commit],
  );

  const deleteBrainDumpNote = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        brainDumpNotes: (previous.brainDumpNotes ?? []).filter((n) => n.id !== id),
      }));
    },
    [commit],
  );

  // Nightly 30-Second Audio Reflection
  const addNightlyAudioNote = useCallback(
    async (input: Omit<NightlyAudioNote, 'id' | 'createdAt'>) => {
      const note: NightlyAudioNote = {
        ...input,
        id: `nightly-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
      };
      await commit((previous) => ({
        ...previous,
        nightlyAudioNotes: [note, ...(previous.nightlyAudioNotes ?? [])],
      }));
    },
    [commit],
  );

  const deleteNightlyAudioNote = useCallback(
    async (id: string) => {
      await commit((previous) => ({
        ...previous,
        nightlyAudioNotes: (previous.nightlyAudioNotes ?? []).filter((n) => n.id !== id),
      }));
    },
    [commit],
  );

  const exportCsv = useCallback(() => {
    const header = [
      'تاریخ برنامه',
      'روز',
      'درس',
      'مبحث',
      'نوع مطالعه',
      'بازدهی',
      'تاریخ مطالعه',
      'دقیقه واقعی',
      'صفحات',
      'تست',
      'مرور',
      'تمرکز',
      'انرژی',
      'روحیه',
      'فهم',
      'یادداشت',
    ];
    const lines = [header.map(csvEscape).join(',')];
    const plan = buildPlan(state.settings.planStartIso, state.customPlanParts);
    for (const log of state.studyLogs) {
      const day = plan.find((item) => item.id === log.dayId);
      const part = day?.parts.find((item) => item.task === log.task);
      lines.push(
        [
          day?.persianDate,
          day?.dayName,
          log.course,
          part?.title ?? '',
          log.studyType ?? 'reading',
          log.efficiency ?? '',
          log.studiedIso,
          log.durationMinutes,
          log.pages,
          log.tests,
          log.reviews,
          log.focus,
          log.energy,
          log.mood,
          log.understanding || '',
          log.note,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    return `\uFEFF${lines.join('\n')}`;
  }, [state.studyLogs, state.settings.planStartIso, state.customPlanParts]);

  const value = useMemo<AppStateContextValue>(
    () => ({
      state,
      ready,
      storageSource,
      saveStudyLog,
      saveReviewLog,
      updateSettings,
      addTestError,
      updateTestErrorStatus,
      markErrorQuizResult,
      toggleDailyHabit,
      createBackup,
      restoreBackup,
      importBackupJson,
      resetData,
      exportCsv,
      addExamTarget,
      updateExamTarget,
      deleteExamTarget,
      setPrimaryExamTarget,
      saveCustomDayParts,
      saveBatchCustomDayParts,
      resetDayParts,
      setDayDutyMode,
      applyCrisisOffsets,
      clearCrisisOffsets,
      toggleMajorCourse,
      addMockExam,
      deleteMockExam,
      addFlashcard,
      reviewFlashcard,
      deleteFlashcard,
      addFocusSession,
      addBrainDumpNote,
      deleteBrainDumpNote,
      addNightlyAudioNote,
      deleteNightlyAudioNote,
    }),
    [
      state,
      ready,
      storageSource,
      saveStudyLog,
      saveReviewLog,
      updateSettings,
      addTestError,
      updateTestErrorStatus,
      markErrorQuizResult,
      toggleDailyHabit,
      createBackup,
      restoreBackup,
      importBackupJson,
      resetData,
      exportCsv,
      addExamTarget,
      updateExamTarget,
      deleteExamTarget,
      setPrimaryExamTarget,
      saveCustomDayParts,
      saveBatchCustomDayParts,
      resetDayParts,
      setDayDutyMode,
      applyCrisisOffsets,
      clearCrisisOffsets,
      toggleMajorCourse,
      addMockExam,
      deleteMockExam,
      addFlashcard,
      reviewFlashcard,
      deleteFlashcard,
      addFocusSession,
      addBrainDumpNote,
      deleteBrainDumpNote,
      addNightlyAudioNote,
      deleteNightlyAudioNote,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const value = React.use(AppStateContext);
  if (!value) throw new Error('useAppState must be used inside AppStateProvider');
  return value;
}
