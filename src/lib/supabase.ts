import { createClient, SupabaseClient } from '@supabase/supabase-js';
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

const CONFIG_KEY = 'masir_supabase_config_v1';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseConfig;
    if (parsed.url && parsed.anonKey) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveSupabaseConfig(cfg: SupabaseConfig | null): void {
  if (typeof window === 'undefined') return;
  if (!cfg || !cfg.url.trim() || !cfg.anonKey.trim()) {
    localStorage.removeItem(CONFIG_KEY);
    return;
  }
  localStorage.setItem(
    CONFIG_KEY,
    JSON.stringify({ url: cfg.url.trim(), anonKey: cfg.anonKey.trim() })
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.anonKey);
}

export async function fetchCloudDatabase(): Promise<Partial<AppDatabase> | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const [stRes, plRes, lgRes, exRes, mkRes, exmRes, fbRes] = await Promise.all([
    sb.from('students').select('*'),
    sb.from('study_plans').select('*'),
    sb.from('study_logs').select('*'),
    sb.from('extra_logs').select('*'),
    sb.from('mistake_notes').select('*'),
    sb.from('exam_results').select('*'),
    sb.from('daily_feedbacks').select('*'),
  ]);

  if (stRes.error || plRes.error || lgRes.error) {
    return null;
  }

  const students: Student[] = (stRes.data || []).map((r) => ({
    id: r.id,
    fullName: r.full_name,
    grade: r.grade,
    field: r.field,
    token: r.token,
    createdAt: r.created_at,
  }));

  const plans: PlanItem[] = (plRes.data || []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    date: r.date,
    timeSlot: r.time_slot,
    subject: r.subject,
    topic: r.topic,
    studyType: r.study_type,
    plannedMinutes: r.planned_minutes,
    targetQuestions: r.target_questions,
  }));

  const logs: StudyLog[] = (lgRes.data || []).map((r) => ({
    id: r.id,
    planItemId: r.plan_item_id,
    studentId: r.student_id,
    date: r.date,
    status: r.status,
    actualMinutes: r.actual_minutes,
    solvedQuestions: r.solved_questions,
    correctQuestions: r.correct_questions,
    scoreOrPercent: r.score_or_percent,
    hardestTopic: r.hardest_topic,
    notes: r.notes,
    updatedAt: r.updated_at,
  }));

  const extraLogs: ExtraLog[] = (exRes.data || []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    date: r.date,
    subject: r.subject,
    topic: r.topic,
    studyType: r.study_type,
    actualMinutes: r.actual_minutes,
    solvedQuestions: r.solved_questions,
    notes: r.notes,
  }));

  const mistakes: MistakeNote[] = (mkRes.data || []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    date: r.date,
    subject: r.subject,
    topic: r.topic,
    reason: r.reason,
    level: r.level,
    correction: r.correction,
    reviewed: r.reviewed,
  }));

  const examResults: ExamResult[] = (exmRes.data || []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    examName: r.exam_name,
    examDate: r.exam_date,
    examType: r.exam_type,
    taraz: r.taraz,
    avgPercent: r.avg_percent,
  }));

  const dailyFeedbacks: DailyFeedback[] = (fbRes.data || []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    date: r.date,
    message: r.message,
    updatedAt: r.updated_at,
  }));

  return { students, plans, logs, extraLogs, mistakes, examResults, dailyFeedbacks };
}

export async function cloudUpsertStudent(s: Student): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('students').upsert({
    id: s.id,
    full_name: s.fullName,
    grade: s.grade,
    field: s.field,
    token: s.token,
    created_at: s.createdAt,
  });
}

export async function cloudUpsertPlans(items: PlanItem[]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || items.length === 0) return;
  await sb.from('study_plans').upsert(
    items.map((p) => ({
      id: p.id,
      student_id: p.studentId,
      date: p.date,
      time_slot: p.timeSlot,
      subject: p.subject,
      topic: p.topic,
      study_type: p.studyType,
      planned_minutes: p.plannedMinutes,
      target_questions: p.targetQuestions,
    }))
  );
}

export async function cloudDeletePlan(planId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('study_plans').delete().eq('id', planId);
}

export async function cloudUpsertLog(l: StudyLog): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('study_logs').upsert(
    {
      id: l.id,
      plan_item_id: l.planItemId,
      student_id: l.studentId,
      date: l.date,
      status: l.status,
      actual_minutes: l.actualMinutes,
      solved_questions: l.solvedQuestions,
      correct_questions: l.correctQuestions,
      score_or_percent: l.scoreOrPercent || '',
      hardest_topic: l.hardestTopic || '',
      notes: l.notes || '',
      updated_at: l.updatedAt,
    },
    { onConflict: 'plan_item_id' }
  );
}

export async function cloudInsertExtra(e: ExtraLog): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('extra_logs').upsert({
    id: e.id,
    student_id: e.studentId,
    date: e.date,
    subject: e.subject,
    topic: e.topic,
    study_type: e.studyType,
    actual_minutes: e.actualMinutes,
    solved_questions: e.solvedQuestions,
    notes: e.notes || '',
  });
}

export async function cloudUpsertMistake(m: MistakeNote): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('mistake_notes').upsert({
    id: m.id,
    student_id: m.studentId,
    date: m.date,
    subject: m.subject,
    topic: m.topic,
    reason: m.reason,
    level: m.level,
    correction: m.correction,
    reviewed: m.reviewed,
  });
}

export async function cloudInsertExamResult(e: ExamResult): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('exam_results').upsert({
    id: e.id,
    student_id: e.studentId,
    exam_name: e.examName,
    exam_date: e.examDate,
    exam_type: e.examType,
    taraz: e.taraz,
    avg_percent: e.avgPercent,
  });
}

export async function cloudUpsertFeedback(f: DailyFeedback): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('daily_feedbacks').upsert(
    {
      id: f.id,
      student_id: f.studentId,
      date: f.date,
      message: f.message,
      updated_at: f.updatedAt,
    },
    { onConflict: 'student_id,date' }
  );
}
