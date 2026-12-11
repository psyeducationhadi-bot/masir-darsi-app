'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserPlus,
  Upload,
  Download,
  Plus,
  Trash2,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileSpreadsheet,
  KeyRound,
  RefreshCw,
  Settings,
  Printer,
  Copy,
  Filter,
  Sparkles,
} from 'lucide-react';
import {
  addDaysISO,
  addExamResult,
  addPlanItems,
  addStudent,
  deletePlanItem,
  getTodayISO,
  loadDB,
  setCounselorPin,
  syncDatabaseFromCloud,
  updatePlanItem,
  upsertDailyFeedback,
} from '@/lib/storage';
import { buildCatchUpSuggestions } from '@/lib/catchUpPlanner';
import { DailyFeedbackBox } from '@/components/DailyFeedback';
import { ExamTracker } from '@/components/ExamTracker';
import {
  downloadScheduleTemplate,
  exportStudentReportExcel,
  parseScheduleExcel,
} from '@/lib/excel';
import { openPrintableReport } from '@/lib/pdfReport';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
} from '@/lib/supabase';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { AppDatabase, PlanItem, Student, StudyLog, StudyType } from '@/types/planner';

export default function CounselorPage() {
  const router = useRouter();
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Settings drawer
  const [showSettings, setShowSettings] = useState(false);
  const [sbUrl, setSbUrl] = useState('');
  const [sbKey, setSbKey] = useState('');
  const [newPin, setNewPin] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');

  // Add student form
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGrade, setNewGrade] = useState<Student['grade']>('یازدهم');
  const [newField, setNewField] = useState<Student['field']>('تجربی');
  const [newToken, setNewToken] = useState('');

  // Add plan item form
  const [timeSlot, setTimeSlot] = useState('۱۴:۰۰–۱۵:۱۵');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [studyType, setStudyType] = useState<StudyType>('جدید');
  const [plannedMinutes, setPlannedMinutes] = useState(75);
  const [targetQuestions, setTargetQuestions] = useState(20);
  const [importMessage, setImportMessage] = useState('');
  const [copyTargetDate, setCopyTargetDate] = useState('');

  useEffect(() => {
    const today = getTodayISO();
    setSelectedDate(today);
    setCopyTargetDate(addDaysISO(today, 1));
    setFromDate(addDaysISO(today, -6));
    setToDate(today);

    const cfg = getSupabaseConfig();
    if (cfg) {
      setSbUrl(cfg.url);
      setSbKey(cfg.anonKey);
    }

    const loaded = loadDB();
    setDb(loaded);
    if (loaded.students.length > 0) {
      setSelectedStudentId(loaded.students[0].id);
    }

    void syncDatabaseFromCloud().then((merged) => {
      setDb({ ...merged });
      if (merged.students.length > 0 && !selectedStudentId) {
        setSelectedStudentId(merged.students[0].id);
      }
    });
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    const merged = await syncDatabaseFromCloud();
    setDb({ ...merged });
    setSyncing(false);
  };

  const selectedStudent = useMemo(
    () => db?.students.find((s) => s.id === selectedStudentId) || null,
    [db, selectedStudentId]
  );

  const dayPlans = useMemo(() => {
    if (!db || !selectedStudentId || !selectedDate) return [];
    return db.plans.filter(
      (p) => p.studentId === selectedStudentId && p.date === selectedDate
    );
  }, [db, selectedStudentId, selectedDate]);

  const logByPlanId = useMemo(() => {
    const map = new Map<string, StudyLog>();
    if (!db || !selectedStudentId) return map;
    db.logs
      .filter((l) => l.studentId === selectedStudentId)
      .forEach((l) => map.set(l.planItemId, l));
    return map;
  }, [db, selectedStudentId]);

  const displayedPlans = useMemo(() => {
    if (!onlyUnread) return dayPlans;
    return dayPlans.filter((p) => {
      const log = logByPlanId.get(p.id);
      return !log || log.status === 'missed' || log.status === 'partial';
    });
  }, [dayPlans, logByPlanId, onlyUnread]);

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const token =
      newToken.trim().toUpperCase() ||
      `STD-${Math.floor(1000 + Math.random() * 9000)}`;
    const student: Student = {
      id: `std-${Date.now()}`,
      fullName: newName.trim(),
      grade: newGrade,
      field: newField,
      token,
      createdAt: getTodayISO(),
    };
    const updated = addStudent(student);
    setDb({ ...updated });
    setSelectedStudentId(student.id);
    setNewName('');
    setNewToken('');
    setShowAddStudent(false);
  };

  const handleAddPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !subject.trim()) return;
    const item: PlanItem = {
      id: `p-${Date.now()}`,
      studentId: selectedStudentId,
      date: selectedDate,
      timeSlot,
      subject: subject.trim(),
      topic: topic.trim(),
      studyType,
      plannedMinutes,
      targetQuestions,
    };
    const updated = updatePlanItem(item);
    setDb({ ...updated });
    setSubject('');
    setTopic('');
  };

  const handleCopyDay = () => {
    if (!selectedStudentId || !copyTargetDate || dayPlans.length === 0) return;
    const clones: PlanItem[] = dayPlans.map((p, idx) => ({
      ...p,
      id: `cp-${Date.now()}-${idx}`,
      date: copyTargetDate,
    }));
    const updated = addPlanItems(clones);
    setDb({ ...updated });
    setImportMessage(`${clones.length} نوبت به تاریخ ${copyTargetDate} کپی شد.`);
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStudentId) return;
    const items = await parseScheduleExcel(file, selectedStudentId);
    if (items.length === 0) {
      setImportMessage('هیچ ردیف معتبری در فایل اکسل پیدا نشد.');
      return;
    }
    const updated = addPlanItems(items);
    setDb({ ...updated });
    setImportMessage(`${items.length} نوبت درسی با موفقیت از فایل اکسل وارد شد.`);
    e.target.value = '';
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveSupabaseConfig({ url: sbUrl, anonKey: sbKey });
    if (newPin.trim()) {
      const updated = setCounselorPin(newPin.trim());
      setDb({ ...updated });
      setNewPin('');
    }
    setSettingsMsg('تنظیمات با موفقیت ذخیره شد.');
    void handleSync();
  };

  if (!db) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        در حال بارگذاری پنل مشاور...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-16">
      <header className="bg-slate-900 text-white px-4 py-4 shadow-md">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-black">پنل مدیریت مشاور</h1>
            <p className="text-xs text-slate-300">
              مدیریت دانش‌آموزان، برنامه‌ریزی روزانه/فایلی، مقایسه و گزارش PDF/اکسل
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSync}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
              همگام‌سازی
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              تنظیمات ابری و رمز
            </button>
            <button
              onClick={() => router.push('/')}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              خروج
            </button>
          </div>
        </div>
      </header>

      {showSettings && (
        <div className="max-w-6xl mx-auto px-4 pt-4">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm grid sm:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Supabase Project URL
              </label>
              <input
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs dir-ltr text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Supabase Anon Key
              </label>
              <input
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="eyJhbGci..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs dir-ltr text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                تغییر رمز ورود مشاور (اختیاری)
              </label>
              <input
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="مثلاً 1405"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs dir-ltr text-left"
              />
            </div>
            <div className="sm:col-span-3 flex items-center justify-between">
              <span className="text-xs text-emerald-700">{settingsMsg}</span>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold"
              >
                ذخیرهٔ تنظیمات و اتصال
              </button>
            </div>
          </form>
        </div>
      )}

      <main className="max-w-6xl mx-auto p-4 grid lg:grid-cols-12 gap-5">
        {/* Sidebar: Students List */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-sm text-slate-800">
                دانش‌آموزان ({db.students.length})
              </h2>
              <button
                onClick={() => setShowAddStudent(!showAddStudent)}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                دانش‌آموز جدید
              </button>
            </div>

            {showAddStudent && (
              <form
                onSubmit={handleCreateStudent}
                className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2"
              >
                <input
                  required
                  placeholder="نام و نام خانوادگی"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newGrade}
                    onChange={(e) =>
                      setNewGrade(e.target.value as Student['grade'])
                    }
                    className="px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="دهم">دهم</option>
                    <option value="یازدهم">یازدهم</option>
                    <option value="دوازدهم">دوازدهم</option>
                  </select>
                  <select
                    value={newField}
                    onChange={(e) =>
                      setNewField(e.target.value as Student['field'])
                    }
                    className="px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="تجربی">تجربی</option>
                    <option value="ریاضی">ریاضی</option>
                    <option value="انسانی">انسانی</option>
                  </select>
                </div>
                <input
                  placeholder="توکن ورود (خالی = تولید خودکار)"
                  value={newToken}
                  onChange={(e) => setNewToken(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white dir-ltr text-left"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >
                  ثبت دانش‌آموز و صدور توکن
                </button>
              </form>
            )}

            <div className="space-y-2">
              {db.students.map((st) => (
                <button
                  key={st.id}
                  onClick={() => setSelectedStudentId(st.id)}
                  className={`w-full text-right p-3 rounded-xl border transition flex items-center justify-between ${
                    st.id === selectedStudentId
                      ? 'bg-blue-50 border-blue-500'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {st.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {st.grade} {st.field}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono bg-slate-100 px-2 py-1 rounded text-slate-700 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    {st.token}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Excel Import & Report Export */}
          {selectedStudent && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-black text-sm text-slate-800 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                عملیات اکسل و کارنامه ({selectedStudent.fullName})
              </h3>

              <div className="space-y-2">
                <label className="block w-full cursor-pointer py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center">
                  <Upload className="w-4 h-4 inline ml-1.5" />
                  آپلود فایل برنامه (هر تعداد روز)
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExcelUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => downloadScheduleTemplate(selectedDate)}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold"
                >
                  دانلود فایل نمونهٔ اکسل برنامه
                </button>
                {importMessage && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 p-2 rounded-lg">
                    {importMessage}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  خروجی گزارش خوانده‌ها و نخوانده‌ها:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500">
                      از تاریخ
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">
                      تا تاریخ
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportStudentReportExcel(
                        selectedStudent,
                        db.plans,
                        db.logs,
                        fromDate,
                        toDate
                      )
                    }
                    className="py-2.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1"
                  >
                    <Download className="w-4 h-4" />
                    گزارش اکسل
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPrintableReport(
                        selectedStudent,
                        db.plans,
                        db.logs,
                        fromDate,
                        toDate
                      )
                    }
                    className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1"
                  >
                    <Printer className="w-4 h-4" />
                    کارنامه PDF
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Main: Daily Editor & Planned vs Actual */}
        <section className="lg:col-span-8 space-y-4">
          {selectedStudent ? (
            <>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-black text-base text-slate-900">
                      برنامه و گزارش روزانه: {selectedStudent.fullName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      مقایسهٔ برنامهٔ اصلی با عملکرد واقعی ثبت‌شده
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOnlyUnread(!onlyUnread)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1 ${
                        onlyUnread
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <Filter className="w-3.5 h-3.5" />
                      فقط نخوانده‌ها
                    </button>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                  </div>
                </div>

                <form
                  onSubmit={handleAddPlan}
                  className="grid sm:grid-cols-6 gap-2 pt-3 border-t border-slate-100"
                >
                  <input
                    placeholder="ساعت (۱۴:۰۰–۱۵:۱۵)"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    required
                    placeholder="درس"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    placeholder="مبحث"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <select
                    value={studyType}
                    onChange={(e) => setStudyType(e.target.value as StudyType)}
                    className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
                  >
                    <option value="جدید">جدید</option>
                    <option value="تثبیت">تثبیت</option>
                    <option value="تست">تست</option>
                    <option value="تشریحی">تشریحی</option>
                    <option value="مرور">مرور</option>
                    <option value="آزمون">آزمون</option>
                  </select>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      title="دقیقه"
                      value={plannedMinutes}
                      onChange={(e) => setPlannedMinutes(Number(e.target.value))}
                      className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      type="number"
                      title="تعداد سوال"
                      value={targetQuestions}
                      onChange={(e) =>
                        setTargetQuestions(Number(e.target.value))
                      }
                      className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن
                  </button>
                </form>

                {dayPlans.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-600">کپی برنامهٔ امروز به تاریخ:</span>
                    <input
                      type="date"
                      value={copyTargetDate}
                      onChange={(e) => setCopyTargetDate(e.target.value)}
                      className="px-2 py-1 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCopyDay}
                      className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      کپی نوبت‌ها
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-600">
                    دستیار هوشمند جبران عقب‌ماندگی (۷ روز اخیر):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const suggestions = buildCatchUpSuggestions(
                        selectedStudent.id,
                        selectedDate,
                        db.plans,
                        db.logs
                      );
                      if (suggestions.length === 0) {
                        setImportMessage(
                          'هیچ نوبت نخوانده‌ای در ۷ روز اخیر برای جبران پیدا نشد.'
                        );
                        return;
                      }
                      const updated = addPlanItems(suggestions);
                      setDb({ ...updated });
                      setImportMessage(
                        `${suggestions.length} نوبت جبرانی هوشمند به برنامهٔ ${selectedDate} اضافه شد.`
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    افزودن خودکار نوبت‌های جبرانی
                  </button>
                </div>
              </div>

              <DailyFeedbackBox
                studentId={selectedStudent.id}
                date={selectedDate}
                editable
                feedback={db.dailyFeedbacks.find(
                  (f) =>
                    f.studentId === selectedStudent.id && f.date === selectedDate
                )}
                onSave={(fb) => {
                  const updated = upsertDailyFeedback(fb);
                  setDb({ ...updated });
                }}
              />

              {/* Comparison Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="p-3">ساعت</th>
                        <th className="p-3">درس و مبحث (برنامه)</th>
                        <th className="p-3">هدف</th>
                        <th className="p-3">وضعیت دانش‌آموز</th>
                        <th className="p-3">عملکرد واقعی</th>
                        <th className="p-3">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedPlans.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-8 text-center text-slate-400"
                          >
                            موردی برای نمایش وجود ندارد.
                          </td>
                        </tr>
                      ) : (
                        displayedPlans.map((p) => {
                          const log = logByPlanId.get(p.id);
                          const isUnread = !log || log.status === 'missed';

                          return (
                            <tr
                              key={p.id}
                              className={isUnread ? 'bg-red-50/40' : ''}
                            >
                              <td className="p-3 whitespace-nowrap text-slate-500">
                                {p.timeSlot}
                              </td>
                              <td className="p-3">
                                <div className="font-bold text-slate-900">
                                  {p.subject}{' '}
                                  <span className="font-normal text-slate-500">
                                    ({p.studyType})
                                  </span>
                                </div>
                                <div className="text-slate-600">{p.topic}</div>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                {p.plannedMinutes} د / {p.targetQuestions} س
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                {!log ? (
                                  <span className="text-slate-500">ثبت‌نشده</span>
                                ) : log.status === 'done' ? (
                                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> انجام
                                    شد
                                  </span>
                                ) : log.status === 'partial' ? (
                                  <span className="text-amber-700 font-bold flex items-center gap-1">
                                    <AlertCircle className="w-3.5 h-3.5" /> ناقص
                                  </span>
                                ) : (
                                  <span className="text-red-700 font-bold flex items-center gap-1">
                                    <XCircle className="w-3.5 h-3.5" /> انجام نشد
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                {log ? (
                                  <div>
                                    <div>
                                      {log.actualMinutes} د /{' '}
                                      {log.solvedQuestions} س{' '}
                                      {log.scoreOrPercent &&
                                        `(${log.scoreOrPercent})`}
                                    </div>
                                    {log.notes && (
                                      <div className="text-[11px] text-slate-500">
                                        {log.notes}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="p-3">
                                <button
                                  onClick={() => {
                                    const updated = deletePlanItem(p.id);
                                    setDb({ ...updated });
                                  }}
                                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                                  title="حذف نوبت"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Student Analytics for Counselor */}
              <AnalyticsCharts
                studentId={selectedStudent.id}
                endDate={selectedDate}
                plans={db.plans}
                logs={db.logs}
                extraLogs={db.extraLogs}
              />

              <ExamTracker
                studentId={selectedStudent.id}
                todayISO={selectedDate}
                exams={db.examResults.filter(
                  (e) => e.studentId === selectedStudent.id
                )}
                onAddExam={(ex) => {
                  const updated = addExamResult(ex);
                  setDb({ ...updated });
                }}
              />
            </>
          ) : (
            <div className="bg-white rounded-2xl p-10 text-center text-slate-500">
              یک دانش‌آموز را از لیست انتخاب کنید یا دانش‌آموز جدید بسازید.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
