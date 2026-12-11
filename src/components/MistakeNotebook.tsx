'use client';

import { useState } from 'react';
import { Plus, CheckCircle2, Circle } from 'lucide-react';
import { MistakeLevel, MistakeNote } from '@/types/planner';

const LEVEL_STYLES: Record<MistakeLevel, { label: string; badge: string }> = {
  red: { label: '🔴 ضعف جدی', badge: 'bg-red-100 text-red-800 border-red-200' },
  yellow: {
    label: '🟡 تسلط ناقص',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  green: {
    label: '🟢 مسلط',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

export function MistakeNotebook({
  studentId,
  todayISO,
  mistakes,
  onSaveMistake,
}: {
  studentId: string;
  todayISO: string;
  mistakes: MistakeNote[];
  onSaveMistake: (m: MistakeNote) => void;
}) {
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [reason, setReason] = useState<MistakeNote['reason']>('بی‌دقتی');
  const [level, setLevel] = useState<MistakeLevel>('red');
  const [correction, setCorrection] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !topic.trim()) return;
    onSaveMistake({
      id: `mk-${Date.now()}`,
      studentId,
      date: todayISO,
      subject: subject.trim(),
      topic: topic.trim(),
      reason,
      level,
      correction: correction.trim(),
      reviewed: false,
    });
    setSubject('');
    setTopic('');
    setCorrection('');
  };

  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-4">
      <div>
        <h3 className="font-black text-sm text-slate-900">
          دفترچهٔ اشتباهات و نقاط ضعف
        </h3>
        <p className="text-xs text-slate-500">
          ثبت تست‌ها و مباحث غلط برای مرور قبل از آزمون جامع
        </p>
      </div>

      <form onSubmit={handleAdd} className="grid sm:grid-cols-2 gap-2">
        <input
          required
          placeholder="درس (مثلاً فلسفه)"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <input
          required
          placeholder="مبحث غلط"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value as MistakeNote['reason'])}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          <option value="بی‌دقتی">علت: بی‌دقتی</option>
          <option value="ضعف علمی">علت: ضعف علمی</option>
          <option value="کمبود زمان">علت: کمبود زمان</option>
          <option value="دام تستی">علت: دام تستی</option>
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value as MistakeLevel)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          <option value="red">🔴 ضعف جدی (بازآموزی فوری)</option>
          <option value="yellow">🟡 تسلط ناقص (تمرین بیشتر)</option>
          <option value="green">🟢 مسلط (مرور دوره‌ای)</option>
        </select>
        <input
          placeholder="نکتهٔ اصلاحی / راه‌حل درست"
          value={correction}
          onChange={(e) => setCorrection(e.target.value)}
          className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <button
          type="submit"
          className="sm:col-span-2 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          ثبت در دفترچهٔ اشتباهات
        </button>
      </form>

      <div className="space-y-2">
        {mistakes.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            هنوز موردی در دفترچهٔ اشتباهات ثبت نشده است.
          </p>
        ) : (
          mistakes.map((m) => (
            <div
              key={m.id}
              className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                m.reviewed
                  ? 'bg-slate-50 border-slate-200 opacity-70'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900">{m.subject}</span>
                  <span className="text-slate-600">— {m.topic}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                      LEVEL_STYLES[m.level].badge
                    }`}
                  >
                    {LEVEL_STYLES[m.level].label}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    ({m.reason})
                  </span>
                </div>
                {m.correction && (
                  <p className="text-slate-700">{m.correction}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSaveMistake({ ...m, reviewed: !m.reviewed })}
                className="text-emerald-600 hover:text-emerald-700 shrink-0"
                title={m.reviewed ? 'مرور شده' : 'علامت زدن به‌عنوان مرور شده'}
              >
                {m.reviewed ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300" />
                )}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
