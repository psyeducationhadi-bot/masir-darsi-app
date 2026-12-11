'use client';

import { useState } from 'react';
import { Award, Plus, TrendingUp } from 'lucide-react';
import { ExamResult } from '@/types/planner';

export function ExamTracker({
  studentId,
  todayISO,
  exams,
  onAddExam,
}: {
  studentId: string;
  todayISO: string;
  exams: ExamResult[];
  onAddExam: (exam: ExamResult) => void;
}) {
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(todayISO);
  const [examType, setExamType] = useState<'konkur' | 'nahayi'>('konkur');
  const [taraz, setTaraz] = useState(5500);
  const [avgPercent, setAvgPercent] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim()) return;
    onAddExam({
      id: `exm-${Date.now()}`,
      studentId,
      examName: examName.trim(),
      examDate: examDate || todayISO,
      examType,
      taraz: Number(taraz) || 0,
      avgPercent: avgPercent.trim(),
    });
    setExamName('');
    setAvgPercent('');
  };

  const maxTaraz = Math.max(1000, ...exams.map((e) => e.taraz));

  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-500" />
            ردیاب تراز و نمرات آزمون
          </h3>
          <p className="text-xs text-slate-500">
            ثبت کارنامهٔ آزمون‌های آزمایشی (قلم‌چی، ماز، گاج) و امتحانات نهایی
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid sm:grid-cols-5 gap-2">
        <input
          required
          placeholder="نام آزمون (مثلاً قلم‌چی ۲۳ آذر)"
          value={examName}
          onChange={(e) => setExamName(e.target.value)}
          className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <select
          value={examType}
          onChange={(e) =>
            setExamType(e.target.value as 'konkur' | 'nahayi')
          }
          className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
        >
          <option value="konkur">آزمون کنکوری</option>
          <option value="nahayi">امتحان نهایی</option>
        </select>
        <input
          type="number"
          placeholder="تراز / نمره"
          value={taraz}
          onChange={(e) => setTaraz(Number(e.target.value))}
          className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <input
          placeholder="میانگین درصد / معدل"
          value={avgPercent}
          onChange={(e) => setAvgPercent(e.target.value)}
          className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
        />
        <div className="sm:col-span-5 flex items-center gap-2">
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
          <button
            type="submit"
            className="flex-1 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            ثبت نتیجهٔ آزمون
          </button>
        </div>
      </form>

      {exams.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            روند تراز / نمرات:
          </div>
          {exams.map((ex) => (
            <div key={ex.id} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-bold text-slate-800">
                  {ex.examName}{' '}
                  <span className="text-[11px] font-normal text-slate-500">
                    ({ex.examType === 'konkur' ? 'کنکوری' : 'نهایی'} •{' '}
                    {ex.examDate})
                  </span>
                </span>
                <span className="font-black text-blue-700">
                  {ex.taraz} {ex.avgPercent && `(${ex.avgPercent})`}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((ex.taraz / maxTaraz) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
