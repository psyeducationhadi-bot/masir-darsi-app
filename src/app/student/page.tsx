'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Plus,
  BarChart3,
  Calendar,
  LogOut,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  BookMarked,
  Sparkles,
} from 'lucide-react';
import {
  addDaysISO,
  addExamResult,
  addExtraLog,
  findStudentByToken,
  formatPersianDate,
  getTodayISO,
  loadDB,
  syncDatabaseFromCloud,
  upsertMistake,
  upsertStudyLog,
} from '@/lib/storage';
import { getDueReviews } from '@/lib/spacedRepetition';
import { StudyTimer } from '@/components/StudyTimer';
import { MistakeNotebook } from '@/components/MistakeNotebook';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { StreakBadge } from '@/components/StreakBadge';
import { DailyFeedbackBox } from '@/components/DailyFeedback';
import { ExamTracker } from '@/components/ExamTracker';
import {
  AppDatabase,
  LogStatus,
  MistakeNote,
  PlanItem,
  Student,
  StudyLog,
  StudyType,
} from '@/types/planner';

export default function StudentPage() {
  const router = useRouter();
  const [student, setStudent] = useState<Student | null>(null);
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'daily' | 'mistakes' | 'report'>(
    'daily'
  );
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Extra study form
  const [showExtraForm, setShowExtraForm] = useState(false);
  const [extraSubject, setExtraSubject] = useState('');
  const [extraTopic, setExtraTopic] = useState('');
  const [extraType, setExtraType] = useState<StudyType>('تست');
  const [extraMinutes, setExtraMinutes] = useState(45);
  const [extraQuestions, setExtraQuestions] = useState(20);

  useEffect(() => {
    setSelectedDate(getTodayISO());
    const token = localStorage.getItem('active_student_token');
    if (!token) {
      router.replace('/');
      return;
    }
    const found = findStudentByToken(token);
    if (!found) {
      router.replace('/');
      return;
    }
    setStudent(found);
    setDb(loadDB());

    void syncDatabaseFromCloud().then((merged) => {
      setDb({ ...merged });
    });
  }, [router]);

  const handleManualSync = async () => {
    setSyncing(true);
    const merged = await syncDatabaseFromCloud();
    setDb({ ...merged });
    setSyncing(false);
  };

  const dayPlans = useMemo(() => {
    if (!db || !student) return [];
    return db.plans.filter(
      (p) => p.studentId === student.id && p.date === selectedDate
    );
  }, [db, student, selectedDate]);

  const logByPlanId = useMemo(() => {
    const map = new Map<string, StudyLog>();
    if (!db || !student) return map;
    db.logs
      .filter((l) => l.studentId === student.id)
      .forEach((l) => map.set(l.planItemId, l));
    return map;
  }, [db, student]);

  const dayExtras = useMemo(() => {
    if (!db || !student) return [];
    return db.extraLogs.filter(
      (e) => e.studentId === student.id && e.date === selectedDate
    );
  }, [db, student, selectedDate]);

  const dueReviews = useMemo(() => {
    if (!db || !student || !selectedDate) return [];
    return getDueReviews(student.id, selectedDate, db.plans, db.logs);
  }, [db, student, selectedDate]);

  const studentMistakes = useMemo(() => {
    if (!db || !student) return [];
    return db.mistakes.filter((m) => m.studentId === student.id);
  }, [db, student]);

  const dailyStats = useMemo(() => {
    let doneCount = 0;
    let totalMinutes = 0;
    let totalQuestions = 0;

    dayPlans.forEach((p) => {
      const log = logByPlanId.get(p.id);
      if (log) {
        if (log.status === 'done') doneCount++;
        totalMinutes += log.actualMinutes;
        totalQuestions += log.solvedQuestions;
      }
    });

    dayExtras.forEach((e) => {
      totalMinutes += e.actualMinutes;
      totalQuestions += e.solvedQuestions;
    });

    return {
      doneCount,
      totalPlans: dayPlans.length,
      totalMinutes,
      totalQuestions,
    };
  }, [dayPlans, logByPlanId, dayExtras]);

  const weeklyStats = useMemo(() => {
    if (!db || !student || !selectedDate) return null;
    const from = addDaysISO(selectedDate, -6);
    const to = selectedDate;
    const weekPlans = db.plans.filter(
      (p) => p.studentId === student.id && p.date >= from && p.date <= to
    );
    const weekLogs = db.logs.filter(
      (l) => l.studentId === student.id && l.date >= from && l.date <= to
    );
    const weekExtras = db.extraLogs.filter(
      (e) => e.studentId === student.id && e.date >= from && e.date <= to
    );

    const doneOrPartial = weekLogs.filter(
      (l) => l.status === 'done' || l.status === 'partial'
    ).length;
    const totalMinutes =
      weekLogs.reduce((s, l) => s + l.actualMinutes, 0) +
      weekExtras.reduce((s, e) => s + e.actualMinutes, 0);
    const totalQuestions =
      weekLogs.reduce((s, l) => s + l.solvedQuestions, 0) +
      weekExtras.reduce((s, e) => s + e.solvedQuestions, 0);

    return {
      from,
      to,
      totalPlans: weekPlans.length,
      doneCount: doneOrPartial,
      adherence:
        weekPlans.length > 0
          ? Math.round((doneOrPartial / weekPlans.length) * 100)
          : 0,
      totalHours: (totalMinutes / 60).toFixed(1),
      totalQuestions,
    };
  }, [db, student, selectedDate]);

  const handleSaveLog = (plan: PlanItem, formData: Partial<StudyLog>) => {
    if (!student) return;
    const existing = logByPlanId.get(plan.id);
    const newLog: StudyLog = {
      id: existing?.id || `log-${Date.now()}`,
      planItemId: plan.id,
      studentId: student.id,
      date: plan.date,
      status: formData.status || existing?.status || 'done',
      actualMinutes:
        formData.actualMinutes ?? existing?.actualMinutes ?? plan.plannedMinutes,
      solvedQuestions:
        formData.solvedQuestions ?? existing?.solvedQuestions ?? plan.targetQuestions,
      correctQuestions: formData.correctQuestions ?? existing?.correctQuestions ?? 0,
      scoreOrPercent: formData.scoreOrPercent ?? existing?.scoreOrPercent ?? '',
      hardestTopic: formData.hardestTopic ?? existing?.hardestTopic ?? '',
      notes: formData.notes ?? existing?.notes ?? '',
      updatedAt: new Date().toISOString(),
    };
    const updated = upsertStudyLog(newLog);
    setDb({ ...updated });
    setEditingPlanId(null);
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !extraSubject.trim()) return;
    const updated = addExtraLog({
      id: `ext-${Date.now()}`,
      studentId: student.id,
      date: selectedDate,
      subject: extraSubject.trim(),
      topic: extraTopic.trim(),
      studyType: extraType,
      actualMinutes: extraMinutes,
      solvedQuestions: extraQuestions,
    });
    setDb({ ...updated });
    setExtraSubject('');
    setExtraTopic('');
    setShowExtraForm(false);
  };

  const handleSaveMistake = (m: MistakeNote) => {
    const updated = upsertMistake(m);
    setDb({ ...updated });
  };

  if (!student || !db) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        در حال بارگذاری پنل دانش‌آموز...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 text-white px-4 py-4 shadow-md">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-black">{student.fullName}</h1>
            <p className="text-xs text-slate-300">
              پایهٔ {student.grade} • رشتهٔ {student.field}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded-lg flex items-center gap-1"
              title="همگام‌سازی ابری"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
              بروزرسانی
            </button>
            <button
              onClick={() => {
                localStorage.removeItem('active_student_token');
                router.push('/');
              }}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab('daily')}
            className={`py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'daily'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4" />
            برنامه روزانه
          </button>
          <button
            onClick={() => setActiveTab('mistakes')}
            className={`py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'mistakes'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BookMarked className="w-4 h-4" />
            دفترچه اشتباهات
          </button>
          <button
            onClick={() => setActiveTab('report')}
            className={`py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'report'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            نمودار و گزارش
          </button>
        </div>

        {/* Date Navigator */}
        <div className="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between">
          <button
            onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
            title="روز قبل"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="text-center">
            <div className="text-sm font-black text-slate-800">
              {formatPersianDate(selectedDate)}
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs text-slate-500 bg-transparent text-center focus:outline-none"
            />
          </div>
          <button
            onClick={() => setSelectedDate(addDaysISO(selectedDate, 1))}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
            title="روز بعد"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {activeTab === 'daily' && (
          <>
            <StreakBadge
              studentId={student.id}
              todayISO={selectedDate}
              logs={db.logs}
            />

            <DailyFeedbackBox
              studentId={student.id}
              date={selectedDate}
              feedback={db.dailyFeedbacks.find(
                (f) => f.studentId === student.id && f.date === selectedDate
              )}
            />

            {/* 1-3-7 Spaced Repetition Alert */}
            {dueReviews.length > 0 && (
              <div className="bg-cyan-50 border border-cyan-200 rounded-xl p-3.5 space-y-1.5">
                <div className="text-xs font-black text-cyan-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-cyan-600" />
                  سررسید مرور فاصله‌دار (۱-۳-۷) امروز:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dueReviews.map((r, i) => (
                    <span
                      key={i}
                      className="text-[11px] bg-white border border-cyan-200 text-cyan-900 px-2.5 py-1 rounded-lg font-bold"
                    >
                      مرور {r.intervalDays} روزه: {r.subject} ({r.topic})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Daily Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                <div className="text-xs text-slate-500">انجام‌شده</div>
                <div className="text-lg font-black text-blue-600">
                  {dailyStats.doneCount} / {dailyStats.totalPlans}
                </div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                <div className="text-xs text-slate-500">ساعت مطالعه</div>
                <div className="text-lg font-black text-emerald-600">
                  {(dailyStats.totalMinutes / 60).toFixed(1)} ساعت
                </div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                <div className="text-xs text-slate-500">تست / سؤال</div>
                <div className="text-lg font-black text-amber-600">
                  {dailyStats.totalQuestions}
                </div>
              </div>
            </div>

            {/* Plan List */}
            <div className="space-y-3">
              {dayPlans.length === 0 ? (
                <div className="bg-white rounded-xl p-8 text-center border border-slate-200 text-slate-500 text-sm">
                  برای این تاریخ برنامه‌ای ثبت نشده است.
                </div>
              ) : (
                dayPlans.map((plan) => {
                  const log = logByPlanId.get(plan.id);
                  const isEditing = editingPlanId === plan.id;

                  return (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      log={log}
                      isEditing={isEditing}
                      onToggleEdit={() =>
                        setEditingPlanId(isEditing ? null : plan.id)
                      }
                      onSave={(data) => handleSaveLog(plan, data)}
                    />
                  );
                })
              )}
            </div>

            {/* Extra Study Section */}
            <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-800">
                  مطالعهٔ خارج از برنامه
                </h3>
                <button
                  onClick={() => setShowExtraForm(!showExtraForm)}
                  className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن مطالعهٔ آزاد
                </button>
              </div>

              {showExtraForm && (
                <form
                  onSubmit={handleAddExtra}
                  className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100"
                >
                  <input
                    required
                    placeholder="نام درس"
                    value={extraSubject}
                    onChange={(e) => setExtraSubject(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    placeholder="مبحث"
                    value={extraTopic}
                    onChange={(e) => setExtraTopic(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <select
                    value={extraType}
                    onChange={(e) => setExtraType(e.target.value as StudyType)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  >
                    <option value="تست">تست</option>
                    <option value="تشریحی">تشریحی</option>
                    <option value="مرور">مرور</option>
                    <option value="جدید">جدید</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="دقیقه"
                      value={extraMinutes}
                      onChange={(e) => setExtraMinutes(Number(e.target.value))}
                      className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="سؤال"
                      value={extraQuestions}
                      onChange={(e) => setExtraQuestions(Number(e.target.value))}
                      className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="col-span-2 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold"
                  >
                    ثبت مطالعهٔ آزاد
                  </button>
                </form>
              )}

              {dayExtras.length > 0 && (
                <div className="space-y-1.5">
                  {dayExtras.map((ex) => (
                    <div
                      key={ex.id}
                      className="text-xs bg-slate-50 p-2 rounded-lg flex justify-between"
                    >
                      <span>
                        <b>{ex.subject}</b> — {ex.topic || 'بدون مبحث'} (
                        {ex.studyType})
                      </span>
                      <span className="text-slate-600">
                        {ex.actualMinutes} دقیقه | {ex.solvedQuestions} سؤال
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'mistakes' && (
          <MistakeNotebook
            studentId={student.id}
            todayISO={selectedDate}
            mistakes={studentMistakes}
            onSaveMistake={handleSaveMistake}
          />
        )}

        {activeTab === 'report' && weeklyStats && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl p-5 border border-slate-200 space-y-4">
              <div>
                <h2 className="font-black text-base text-slate-900">
                  گزارش ۷ روزهٔ من
                </h2>
                <p className="text-xs text-slate-500">
                  از {weeklyStats.from} تا {weeklyStats.to}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-blue-50 p-3 rounded-xl text-center">
                  <div className="text-xs text-blue-700">پایبندی به برنامه</div>
                  <div className="text-xl font-black text-blue-900">
                    {weeklyStats.adherence}٪
                  </div>
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl text-center">
                  <div className="text-xs text-emerald-700">مجموع مطالعه</div>
                  <div className="text-xl font-black text-emerald-900">
                    {weeklyStats.totalHours} ساعت
                  </div>
                </div>
                <div className="bg-amber-50 p-3 rounded-xl text-center">
                  <div className="text-xs text-amber-700">تست و سؤال</div>
                  <div className="text-xl font-black text-amber-900">
                    {weeklyStats.totalQuestions}
                  </div>
                </div>
                <div className="bg-slate-100 p-3 rounded-xl text-center">
                  <div className="text-xs text-slate-600">نوبت‌های انجام‌شده</div>
                  <div className="text-xl font-black text-slate-900">
                    {weeklyStats.doneCount} / {weeklyStats.totalPlans}
                  </div>
                </div>
              </div>
            </div>

            <AnalyticsCharts
              studentId={student.id}
              endDate={selectedDate}
              plans={db.plans}
              logs={db.logs}
              extraLogs={db.extraLogs}
            />

            <ExamTracker
              studentId={student.id}
              todayISO={selectedDate}
              exams={db.examResults.filter((e) => e.studentId === student.id)}
              onAddExam={(ex) => {
                const updated = addExamResult(ex);
                setDb({ ...updated });
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}

function PlanCard({
  plan,
  log,
  isEditing,
  onToggleEdit,
  onSave,
}: {
  plan: PlanItem;
  log?: StudyLog;
  isEditing: boolean;
  onToggleEdit: () => void;
  onSave: (data: Partial<StudyLog>) => void;
}) {
  const [status, setStatus] = useState<LogStatus>(log?.status || 'done');
  const [actualMinutes, setActualMinutes] = useState(
    log?.actualMinutes ?? plan.plannedMinutes
  );
  const [solvedQuestions, setSolvedQuestions] = useState(
    log?.solvedQuestions ?? plan.targetQuestions
  );
  const [correctQuestions, setCorrectQuestions] = useState(
    log?.correctQuestions ?? 0
  );
  const [scoreOrPercent, setScoreOrPercent] = useState(
    log?.scoreOrPercent || ''
  );
  const [hardestTopic, setHardestTopic] = useState(log?.hardestTopic || '');
  const [notes, setNotes] = useState(log?.notes || '');

  const statusBadge = () => {
    if (!log)
      return (
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
          ثبت‌نشده
        </span>
      );
    if (log.status === 'done')
      return (
        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" /> انجام شد
        </span>
      );
    if (log.status === 'partial')
      return (
        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5" /> ناقص
        </span>
      );
    return (
      <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 flex items-center gap-1">
        <XCircle className="w-3.5 h-3.5" /> انجام نشد
      </span>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
      <div
        onClick={onToggleEdit}
        className="p-4 cursor-pointer hover:bg-slate-50 transition flex items-start justify-between gap-3"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800">
              {plan.subject}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
              {plan.studyType}
            </span>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3" /> {plan.timeSlot}
            </span>
          </div>
          <div className="font-bold text-sm text-slate-900">{plan.topic}</div>
          <div className="text-xs text-slate-500">
            هدف: {plan.plannedMinutes} دقیقه • {plan.targetQuestions} سؤال
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {statusBadge()}
          <span className="text-[11px] text-blue-600 font-bold">
            {isEditing ? 'بستن' : 'تایمر و ثبت گزارش'}
          </span>
        </div>
      </div>

      {isEditing && (
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          <StudyTimer onApplyMinutes={(m) => setActualMinutes(m)} />

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['done', 'انجام شد', 'bg-emerald-600 text-white'],
                ['partial', 'ناقص', 'bg-amber-500 text-white'],
                ['missed', 'انجام نشد', 'bg-red-600 text-white'],
              ] as const
            ).map(([val, label, activeCls]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatus(val)}
                className={`py-2 rounded-lg text-xs font-bold border ${
                  status === val
                    ? activeCls
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                زمان واقعی (دقیقه)
              </label>
              <input
                type="number"
                value={actualMinutes}
                onChange={(e) => setActualMinutes(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                سؤال حل‌شده
              </label>
              <input
                type="number"
                value={solvedQuestions}
                onChange={(e) => setSolvedQuestions(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                تعداد درست
              </label>
              <input
                type="number"
                value={correctQuestions}
                onChange={(e) => setCorrectQuestions(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">
                درصد یا نمره
              </label>
              <input
                type="text"
                placeholder="مثلاً ۸۰٪"
                value={scoreOrPercent}
                onChange={(e) => setScoreOrPercent(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="سخت‌ترین مبحث این نوبت"
              value={hardestTopic}
              onChange={(e) => setHardestTopic(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            />
            <input
              type="text"
              placeholder="یادداشت یا توضیح برای مشاور"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              onSave({
                status,
                actualMinutes,
                solvedQuestions,
                correctQuestions,
                scoreOrPercent,
                hardestTopic,
                notes,
              })
            }
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
          >
            ذخیرهٔ گزارش نوبت
          </button>
        </div>
      )}
    </div>
  );
}
