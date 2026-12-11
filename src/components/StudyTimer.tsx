'use client';

import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, Check } from 'lucide-react';

export function StudyTimer({
  onApplyMinutes,
}: {
  onApplyMinutes: (minutes: number) => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white px-3 py-2 rounded-xl">
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-slate-300">تایمر مطالعه:</span>
        <span className="font-mono text-base font-black text-amber-400">
          {formatted}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setRunning(!running)}
          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold flex items-center gap-1"
        >
          {running ? (
            <>
              <Pause className="w-3.5 h-3.5" /> توقف
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" /> شروع
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSeconds(0);
          }}
          className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600"
          title="صفر کردن"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        {seconds >= 60 && (
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              onApplyMinutes(Math.max(1, Math.round(seconds / 60)));
            }}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" /> ثبت {Math.round(seconds / 60)} دقیقه
          </button>
        )}
      </div>
    </div>
  );
}
