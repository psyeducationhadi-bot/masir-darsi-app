'use client';

import { useEffect, useState } from 'react';
import { MessageSquareHeart, Send } from 'lucide-react';
import { DailyFeedback } from '@/types/planner';

export function DailyFeedbackBox({
  studentId,
  date,
  feedback,
  editable,
  onSave,
}: {
  studentId: string;
  date: string;
  feedback?: DailyFeedback;
  editable?: boolean;
  onSave?: (fb: DailyFeedback) => void;
}) {
  const [text, setText] = useState(feedback?.message || '');

  useEffect(() => {
    setText(feedback?.message || '');
  }, [feedback, date, studentId]);

  if (!editable && !feedback?.message) return null;

  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3.5 space-y-2">
      <div className="text-xs font-black text-indigo-900 flex items-center gap-1.5">
        <MessageSquareHeart className="w-4 h-4 text-indigo-600" />
        بازخورد و پیام مشاور برای این روز:
      </div>

      {editable ? (
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="نظر تشویقی یا نکتهٔ اصلاحی برای دانش‌آموز بنویسید..."
            className="flex-1 px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!onSave || !text.trim()) return;
              onSave({
                id: feedback?.id || `fb-${studentId}-${date}`,
                studentId,
                date,
                message: text.trim(),
                updatedAt: new Date().toISOString(),
              });
            }}
            className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            ارسال
          </button>
        </div>
      ) : (
        <p className="text-xs text-indigo-950 leading-relaxed bg-white/80 p-2.5 rounded-lg border border-indigo-100">
          {feedback?.message}
        </p>
      )}
    </div>
  );
}
