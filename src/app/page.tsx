'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ShieldCheck, KeyRound, ArrowLeft, Lock } from 'lucide-react';
import {
  findStudentByToken,
  loadDB,
  syncDatabaseFromCloud,
} from '@/lib/storage';

const APP_ROLE = process.env.NEXT_PUBLIC_APP_ROLE; // 'student' | 'counselor' | undefined

export default function HomePage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [studentError, setStudentError] = useState('');
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void syncDatabaseFromCloud();
    if (APP_ROLE === 'student' && localStorage.getItem('active_student_token')) {
      const st = findStudentByToken(
        localStorage.getItem('active_student_token') || ''
      );
      if (st) router.replace('/student');
    }
    if (
      APP_ROLE === 'counselor' &&
      sessionStorage.getItem('counselor_unlocked') === '1'
    ) {
      router.replace('/counselor');
    }
  }, [router]);

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncing(true);
    await syncDatabaseFromCloud();
    setSyncing(false);

    const student = findStudentByToken(token);
    if (!student) {
      setStudentError(
        'توکن واردشده معتبر نیست. لطفاً توکن را از مشاور خود دریافت کنید.'
      );
      return;
    }
    localStorage.setItem('active_student_token', student.token);
    router.push('/student');
  };

  const handleCounselorLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const db = loadDB();
    const expected = db.counselorPin || '1405';
    if (pin.trim() !== expected) {
      setPinError('رمز ورود مشاور نادرست است (پیش‌فرض: 1405).');
      return;
    }
    sessionStorage.setItem('counselor_unlocked', '1');
    router.push('/counselor');
  };

  const showStudent = APP_ROLE !== 'counselor';
  const showCounselor = APP_ROLE !== 'student';

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-white">
      <div className="max-w-3xl w-full space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-400/30">
            {APP_ROLE === 'student'
              ? 'اپلیکیشن دانش‌آموز — کنکور و امتحان نهایی'
              : APP_ROLE === 'counselor'
              ? 'پنل اختصاصی مشاور — مدیریت و تحلیل'
              : 'نسخهٔ حرفه‌ای — کنکور و امتحان نهایی'}
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            سامانهٔ هوشمند مسیر درسی
          </h1>
          <p className="text-slate-300 text-sm sm:text-base">
            برنامه‌ریزی دقیق، تایمر مطالعه، مرور ۱-۳-۷، دفترچهٔ اشتباهات و همگام‌سازی ابری
          </p>
        </div>

        <div
          className={`grid gap-5 ${
            showStudent && showCounselor ? 'md:grid-cols-2' : 'max-w-md mx-auto'
          }`}
        >
          {showStudent && (
            <div className="bg-white text-slate-900 rounded-2xl p-6 shadow-xl border border-slate-200 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-4">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-black mb-1">ورود دانش‌آموز</h2>
                <p className="text-sm text-slate-600 mb-4">
                  مشاهدهٔ برنامهٔ روزانه، تایمر مطالعه، مرور ۱-۳-۷ و دفترچهٔ اشتباهات.
                </p>

                <form onSubmit={handleStudentLogin} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      توکن اختصاصی دانش‌آموز
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                      <input
                        type="text"
                        value={token}
                        onChange={(e) => {
                          setToken(e.target.value);
                          setStudentError('');
                        }}
                        placeholder="مثلاً: MILAD-1405"
                        className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dir-ltr text-left"
                      />
                    </div>
                    {studentError && (
                      <p className="text-xs text-red-600 mt-1">{studentError}</p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={syncing}
                    className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                  >
                    {syncing ? 'در حال بررسی...' : 'ورود به پنل دانش‌آموز'}
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </form>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                <span>توکن نمونه برای تست:</span>
                <button
                  type="button"
                  onClick={() => setToken('MILAD-1405')}
                  className="font-mono font-bold text-blue-600 hover:underline"
                >
                  MILAD-1405
                </button>
              </div>
            </div>
          )}

          {showCounselor && (
            <div className="bg-slate-800/90 text-white rounded-2xl p-6 shadow-xl border border-slate-700 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-black mb-1">پنل مدیریت مشاور</h2>
                <p className="text-sm text-slate-300 mb-4">
                  مدیریت دانش‌آموزان، ویرایش روزانه، آپلود اکسل، مقایسه و کارنامهٔ PDF/اکسل.
                </p>

                <form onSubmit={handleCounselorLogin} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      رمز عبور مشاور (پیش‌فرض: 1405)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                      <input
                        type="password"
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value);
                          setPinError('');
                        }}
                        placeholder="1405"
                        className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-600 bg-slate-900 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 dir-ltr text-left"
                      />
                    </div>
                    {pinError && (
                      <p className="text-xs text-red-400 mt-1">{pinError}</p>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition"
                  >
                    ورود به پنل مشاور
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
