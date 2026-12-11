import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  Card,
  Header,
  Icon,
  NativeBarChart,
  PrimaryButton,
  ProgressRing,
  RtlText,
  Screen,
  SectionTitle,
  SegmentedControl,
} from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { analyzeMajorMinorBalance } from '@/lib/balance-analysis';
import { addDays, faNumber, formatMinutes, persianShortDate } from '@/lib/format';
import { isoToJalali, JALALI_MONTHS } from '@/lib/jalali';
import { calculatePaceMatrix } from '@/lib/pace-matrix';
import { generateWeeklyReportPdf } from '@/lib/pdf-reports';
import { weeklyPlans } from '@/lib/plan';
import type { StudyType } from '@/types/app';

const STUDY_TYPE_META: Record<StudyType, { title: string; color: string }> = {
  reading: { title: 'درسنامه و متنی', color: '#2696C8' },
  testing: { title: 'تست‌زنی آموزشی', color: '#E86339' },
  summary: { title: 'خلاصه‌نویسی', color: '#8E44AD' },
  review: { title: 'مرور سریع', color: '#10B981' },
  analysis: { title: 'تحلیل تست و خطا', color: '#F59E0B' },
};

type TimeScale = 'daily' | 'weekly' | 'monthly';

export default function ReportsScreen() {
  const { state } = useAppState();
  const { colors } = useAppTheme();
  const [scale, setScale] = useState<TimeScale>('daily');
  const { days, today } = usePlan();
  const [exportingPdf, setExportingPdf] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);
  const shareCardRef = useRef<View>(null);

  const exactIndex = days.findIndex((item) => item.isoDate === today);
  const currentIndex = exactIndex >= 0 ? exactIndex : today < days[0].isoDate ? -1 : days.length - 1;

  // Overall totals
  const totals = useMemo(
    () => ({
      minutes: state.studyLogs.reduce((sum, item) => sum + item.durationMinutes, 0),
      pages: state.studyLogs.reduce((sum, item) => sum + item.pages, 0),
      tests: state.studyLogs.reduce((sum, item) => sum + item.tests, 0),
      reviews: state.studyLogs.reduce((sum, item) => sum + item.reviews, 0) + state.reviewLogs.length,
      focus: state.studyLogs.length ? state.studyLogs.reduce((sum, item) => sum + item.focus, 0) / state.studyLogs.length : 0,
      uniqueDays: new Set(state.studyLogs.map((item) => item.studiedIso || item.createdAt.slice(0, 10))).size,
    }),
    [state.reviewLogs.length, state.studyLogs],
  );

  // --- 1. DAILY METRICS & TREND (Last 14 days) ---
  const dailyData = useMemo(() => {
    const last14Days = currentIndex >= 0
      ? days.slice(Math.max(0, currentIndex - 13), currentIndex + 1)
      : days.slice(0, 14);

    const values = last14Days.map((d) => {
      return state.studyLogs
        .filter((l) => (l.studiedIso ? l.studiedIso === d.isoDate : l.dayId === d.id))
        .reduce((sum, l) => sum + l.durationMinutes, 0);
    });

    const labels = last14Days.map((d) => {
      const parts = persianShortDate(d.isoDate).split(' ');
      return `${d.dayName.slice(0, 3)} ${parts[0]}`;
    });

    const yesterdayIso = addDays(today, -1);
    const todayMins = state.studyLogs
      .filter((l) => (l.studiedIso ? l.studiedIso === today : false))
      .reduce((sum, l) => sum + l.durationMinutes, 0);

    const yesterdayMins = state.studyLogs
      .filter((l) => (l.studiedIso ? l.studiedIso === yesterdayIso : false))
      .reduce((sum, l) => sum + l.durationMinutes, 0);

    const diff = todayMins - yesterdayMins;
    const pct = yesterdayMins > 0 ? Math.round((diff / yesterdayMins) * 100) : (todayMins > 0 ? 100 : 0);

    let trendStatus: 'progress' | 'decline' | 'stable' = 'stable';
    if (diff >= 15) trendStatus = 'progress';
    else if (diff <= -15) trendStatus = 'decline';

    return {
      values,
      labels,
      todayMins,
      yesterdayMins,
      diff,
      pct,
      trendStatus,
    };
  }, [currentIndex, days, state.studyLogs, today]);

  // --- 2. WEEKLY METRICS & TREND (Last 8 weeks) ---
  const weeklyData = useMemo(() => {
    const allWeeks = weeklyPlans(days);
    const last8Weeks = allWeeks.slice(0, Math.max(1, Math.min(allWeeks.length, 8)));

    const values = last8Weeks.map((w) => {
      return state.studyLogs
        .filter((l) => w.days.some((d) => (l.studiedIso ? l.studiedIso === d.isoDate : l.dayId === d.id)))
        .reduce((sum, l) => sum + l.durationMinutes, 0);
    });

    const labels = last8Weeks.map((w) => `هفته ${faNumber(w.week)}`);

    // Compare current active week with prior week
    const currentWeekIndex = last8Weeks.findIndex((w) => w.days.some((d) => d.isoDate === today));
    const activeWeekMins = currentWeekIndex >= 0 ? values[currentWeekIndex] : (values[values.length - 1] || 0);
    const prevWeekMins = currentWeekIndex > 0 ? values[currentWeekIndex - 1] : 0;
    const diff = activeWeekMins - prevWeekMins;

    let trendStatus: 'progress' | 'decline' | 'stable' = 'stable';
    if (diff >= 60) trendStatus = 'progress';
    else if (diff <= -60) trendStatus = 'decline';

    return {
      values,
      labels,
      activeWeekMins,
      prevWeekMins,
      diff,
      trendStatus,
    };
  }, [days, state.studyLogs, today]);

  // --- 3. MONTHLY METRICS & TREND ---
  const monthlyData = useMemo(() => {
    const monthTotals: Record<number, number> = {};
    for (let m = 1; m <= 12; m++) monthTotals[m] = 0;

    state.studyLogs.forEach((l) => {
      const date = l.studiedIso || l.createdAt.slice(0, 10);
      try {
        const { jm } = isoToJalali(date);
        monthTotals[jm] = (monthTotals[jm] || 0) + l.durationMinutes;
      } catch {
        // ignore
      }
    });

    const todayJalali = isoToJalali(today);
    const currentJalaliMonth = todayJalali.jm;

    // Show last 6 relevant Jalali months
    const relevantMonths = [7, 8, 9, 10, 11, 12, 1, 2].filter((m) => monthTotals[m] > 0 || m === currentJalaliMonth);
    const displayMonths = relevantMonths.length > 0 ? relevantMonths : [7, 8, 9, 10];

    const values = displayMonths.map((m) => monthTotals[m]);
    const labels = displayMonths.map((m) => JALALI_MONTHS[m - 1]);

    const currentMonthMins = monthTotals[currentJalaliMonth] || 0;
    const prevMonthIdx = currentJalaliMonth === 1 ? 12 : currentJalaliMonth - 1;
    const prevMonthMins = monthTotals[prevMonthIdx] || 0;
    const diff = currentMonthMins - prevMonthMins;

    let trendStatus: 'progress' | 'decline' | 'stable' = 'stable';
    if (diff >= 120) trendStatus = 'progress';
    else if (diff <= -120) trendStatus = 'decline';

    return {
      values,
      labels,
      currentMonthMins,
      prevMonthMins,
      diff,
      trendStatus,
      monthName: JALALI_MONTHS[currentJalaliMonth - 1],
    };
  }, [state.studyLogs, today]);

  // Selection of active chart values & labels
  const activeChart = useMemo(() => {
    if (scale === 'weekly') return { values: weeklyData.values, labels: weeklyData.labels, title: 'زمان مطالعه هفتگی (دقیقه)' };
    if (scale === 'monthly') return { values: monthlyData.values, labels: monthlyData.labels, title: 'زمان مطالعه ماهانه (دقیقه)' };
    return { values: dailyData.values, labels: dailyData.labels, title: 'زمان مطالعه روزانه (دقیقه)' };
  }, [scale, dailyData, weeklyData, monthlyData]);

  // Performance calculations
  const plannedToDate = days.slice(0, Math.max(0, currentIndex + 1)).reduce((sum, day) => sum + day.plannedMinutes, 0);
  const timeProgress = plannedToDate ? Math.min(1, totals.minutes / plannedToDate) : 0;
  const recentDays = currentIndex >= 0 ? days.slice(Math.max(0, currentIndex - 6), currentIndex + 1) : [];
  const recentIds = new Set(recentDays.map((item) => item.id));
  const weeklyLogs = state.studyLogs.filter((item) => recentIds.has(item.dayId));
  const weeklyMinutes = weeklyLogs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const activeDays7 = new Set(weeklyLogs.map((item) => item.dayId)).size;
  const weeklyGoalProgress = Math.min(1, weeklyMinutes / Math.max(1, state.settings.weeklyGoalMinutes));

  const performanceScore = Math.min(
    100,
    Math.round(weeklyGoalProgress * 55 + (activeDays7 / 7) * 25 + (totals.focus / 5) * 20),
  );

  // Study Type & Efficiency Breakdown
  const studyTypeBreakdown = useMemo(() => {
    const counts: Record<StudyType, number> = {
      reading: 0,
      testing: 0,
      summary: 0,
      review: 0,
      analysis: 0,
    };
    for (const log of state.studyLogs) {
      const type = log.studyType || 'reading';
      counts[type] = (counts[type] || 0) + log.durationMinutes;
    }
    const total = Math.max(1, Object.values(counts).reduce((s, v) => s + v, 0));
    const avgEfficiency = state.studyLogs.length
      ? Math.round(state.studyLogs.reduce((s, l) => s + (l.efficiency || 75), 0) / state.studyLogs.length)
      : 0;

    return { counts, total, avgEfficiency };
  }, [state.studyLogs]);

  // Pace Matrix & Balance Analysis
  const paceSummary = useMemo(() => calculatePaceMatrix(state.studyLogs), [state.studyLogs]);
  const balance = useMemo(
    () => analyzeMajorMinorBalance(state.studyLogs, state.majorCourseIds),
    [state.studyLogs, state.majorCourseIds],
  );

  // Weekly PDF Export
  async function handleExportWeeklyPdf() {
    setExportingPdf(true);
    try {
      const currentWeekNumber = recentDays.length > 0 ? recentDays[0].week : 1;
      const startIso = recentDays.length > 0 ? recentDays[0].isoDate : days[0].isoDate;
      const endIso = recentDays.length > 0 ? recentDays[recentDays.length - 1].isoDate : days[days.length - 1].isoDate;
      const plannedWeekMinutes = recentDays.reduce((s, d) => s + d.plannedMinutes, 0) || state.settings.weeklyGoalMinutes;

      const res = await generateWeeklyReportPdf({
        settings: state.settings,
        weekNumber: currentWeekNumber,
        startDateIso: startIso,
        endDateIso: endIso,
        studyLogs: weeklyLogs,
        plannedMinutes: plannedWeekMinutes,
        days: recentDays,
      });
      if (res) {
        Alert.alert('موفق', 'کارنامه هفتگی با موفقیت آماده و ارسال شد.');
      }
    } catch {
      Alert.alert('خطا', 'مشکلی در تولید فایل کارنامه رخ داد.');
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleShareAchievementCard() {
    if (!shareCardRef.current) return;
    setSharingCard(true);
    try {
      const uri = await captureRef(shareCardRef, { format: 'png', quality: 1 });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'اشتراک‌گذاری کارت دستاورد مسیر بالینی',
        });
      } else {
        Alert.alert('ذخیره شد', `تصویر کارت در مسیر زیر ذخیره شد:\n${uri}`);
      }
    } catch {
      Alert.alert('خطا', 'ساخت کارت تصویری با مشکل مواجه شد.');
    } finally {
      setSharingCard(false);
    }
  }

  return (
    <Screen>
      <Header title="گزارش‌ها و رهگیری پیشرفت" subtitle="نمودارهای دقیق روزانه، هفتگی و ماهانه با نشانگر افت یا پیشرفت" />

      {/* Shareable Graphic Achievement Card */}
      <View
        ref={shareCardRef}
        collapsable={false}
        style={{
          backgroundColor: '#1E1B4B',
          borderRadius: 22,
          padding: 18,
          gap: 12,
          borderWidth: 1,
          borderColor: '#4338CA',
        }}>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <RtlText style={{ color: '#A5B4FC', fontSize: 11, fontWeight: '800' }}>کارنامه دستاورد کنکور ارشد روان‌شناسی</RtlText>
            <RtlText style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>{state.settings.name}</RtlText>
          </View>
          <View style={{ backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
            <RtlText style={{ color: '#34D399', fontWeight: '900', fontSize: 13 }}>
              امتیاز {faNumber(performanceScore)} / ۱۰۰
            </RtlText>
          </View>
        </View>
        <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
          {[
            { label: 'ساعت مطالعه کل', val: formatMinutes(totals.minutes) },
            { label: 'تست ثبت‌شده', val: faNumber(totals.tests) },
            { label: 'آزمون آزمایشی', val: faNumber(state.mockExams.length) },
          ].map((b) => (
            <View key={b.label} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, alignItems: 'center', gap: 2 }}>
              <RtlText style={{ color: '#C7D2FE', fontSize: 9 }}>{b.label}</RtlText>
              <RtlText style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>{b.val}</RtlText>
            </View>
          ))}
        </View>
      </View>

      {/* Top Action Buttons */}
      <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            secondary
            title={sharingCard ? 'در حال ساخت تصویر...' : 'اشتراک کارت دستاورد'}
            icon={<Icon android="share" ios="square.and.arrow.up" color={colors.primary} size={18} />}
            onPress={() => void handleShareAchievementCard()}
          />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            secondary
            title="آزمون‌های آزمایشی و تراز"
            icon={<Icon android="assignment" ios="doc.text" color={colors.teal} size={18} />}
            onPress={() => router.push('/mock-exams')}
          />
        </View>
      </View>

      {/* Official PDF Export Card */}
      <Card style={{ backgroundColor: colors.primarySoft, borderColor: `${colors.primary}44`, gap: 8 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 15 }}>کارنامه رسمی و قابل چاپ</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              فرمت استاندارد A4 همراه با جدول ریز عملکرد جهت بررسی روند تحصیلی
            </RtlText>
          </View>
          <PrimaryButton
            title={exportingPdf ? 'در حال تولید...' : 'خروجی کارنامه PDF'}
            icon={<Icon android="picture_as_pdf" ios="doc.text.fill" color="#FFFFFF" size={18} />}
            onPress={() => void handleExportWeeklyPdf()}
          />
        </View>
      </Card>

      {/* Time Scale Segmented Control: Daily, Weekly, Monthly */}
      <SectionTitle title="رهگیری زمان مطالعه و تحلیل روند" />
      <SegmentedControl
        value={scale}
        onChange={(v) => setScale(v as TimeScale)}
        items={[
          { key: 'daily', label: '📅 روزانه (۱۴ روز)' },
          { key: 'weekly', label: '📆 هفتگی (۸ هفته)' },
          { key: 'monthly', label: '🗓️ ماهانه' },
        ]}
      />

      {/* Progress & Decline Trend Tracker Card */}
      <Card
        style={{
          gap: 12,
          backgroundColor:
            (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'progress'
              ? colors.tealSoft
              : (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'decline'
                ? colors.redSoft
                : colors.surface,
          borderColor:
            (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'progress'
              ? colors.teal
              : (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'decline'
                ? colors.red
                : colors.border,
        }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 50,
              height: 50,
              borderRadius: 16,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon
              android={
                (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'progress'
                  ? 'trending_up'
                  : (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'decline'
                    ? 'trending_down'
                    : 'trending_flat'
              }
              ios={
                (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'progress'
                  ? 'chart.line.uptrend.xyaxis'
                  : 'chart.line.downtrend.xyaxis'
              }
              color={
                (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'progress'
                  ? colors.teal
                  : (scale === 'daily' ? dailyData.trendStatus : scale === 'weekly' ? weeklyData.trendStatus : monthlyData.trendStatus) === 'decline'
                    ? colors.red
                    : colors.primary
              }
              size={28}
            />
          </View>

          <View style={{ flex: 1, gap: 3 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 14 }}>
              {scale === 'daily'
                ? dailyData.trendStatus === 'progress'
                  ? `🟢 پیشرفت روزانه: ${formatMinutes(Math.abs(dailyData.diff))} بیشتر از دیروز`
                  : dailyData.trendStatus === 'decline'
                    ? `🔴 افت روزانه: ${formatMinutes(Math.abs(dailyData.diff))} کمتر از دیروز`
                    : '🔵 ثبات روزانه: حفظ ساعت مطالعه نسبت به دیروز'
                : scale === 'weekly'
                  ? weeklyData.trendStatus === 'progress'
                    ? `🟢 پیشرفت هفتگی: ${formatMinutes(Math.abs(weeklyData.diff))} رشد نسبت به هفته قبل`
                    : weeklyData.trendStatus === 'decline'
                      ? `🔴 افت هفتگی: ${formatMinutes(Math.abs(weeklyData.diff))} کاهش نسبت به هفته قبل`
                      : '🔵 ثبات هفتگی: تداوم میانگین مطالعه'
                  : monthlyData.trendStatus === 'progress'
                    ? `🟢 رشد ماهانه: ${formatMinutes(Math.abs(monthlyData.diff))} مطالعه بیشتر در ${monthlyData.monthName}`
                    : monthlyData.trendStatus === 'decline'
                      ? `🔴 افت ماهانه: ${formatMinutes(Math.abs(monthlyData.diff))} کمتر نسبت به ماه گذشته`
                      : '🔵 ثبات ماهانه'}
            </RtlText>

            <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
              {scale === 'daily'
                ? dailyData.yesterdayMins > 0
                  ? `امروز: ${formatMinutes(dailyData.todayMins)} | دیروز: ${formatMinutes(dailyData.yesterdayMins)} (تغییر: ${faNumber(dailyData.pct)}٪)`
                  : `امروز: ${formatMinutes(dailyData.todayMins)} مطالعه ثبت شده است.`
                : scale === 'weekly'
                  ? `هفته جاری: ${formatMinutes(weeklyData.activeWeekMins)} | هفته پیش: ${formatMinutes(weeklyData.prevWeekMins)}`
                  : `ماه جاری (${monthlyData.monthName}): ${formatMinutes(monthlyData.currentMonthMins)}`}
            </RtlText>
          </View>
        </View>
      </Card>

      {/* Main Bar Chart */}
      <Card>
        <SectionTitle title={activeChart.title} />
        <NativeBarChart
          values={activeChart.values}
          labels={activeChart.labels}
          color={
            scale === 'daily'
              ? colors.primary
              : scale === 'weekly'
                ? colors.teal
                : colors.indigo
          }
        />
      </Card>

      {/* KPI Overview Cards */}
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 }}>
        {[
          { label: 'کل زمان مطالعه', value: formatMinutes(totals.minutes), color: colors.primary },
          { label: 'تست‌های حل‌شده', value: faNumber(totals.tests), color: colors.orange },
          { label: 'صفحات خوانده‌شده', value: faNumber(totals.pages), color: colors.teal },
          { label: 'تعداد روزهای فعال', value: `${faNumber(totals.uniqueDays)} روز`, color: colors.blue },
        ].map((item) => (
          <Card key={item.label} style={{ width: '48%', flexGrow: 1, elevation: 0 }}>
            <RtlText style={{ color: item.color, fontSize: 12, fontWeight: '800' }}>{item.label}</RtlText>
            <RtlText style={{ fontSize: 19, fontWeight: '900' }}>{item.value}</RtlText>
          </Card>
        ))}
      </View>

      {/* Study Type Breakdown */}
      <Card style={{ gap: 14 }}>
        <SectionTitle title="تفکیک دقیق نوع مطالعه و بازدهی" />
        <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>
          سهم هر نوع فعالیت در ارتقای کیفیت مطالعه و تثبیت در حافظه بلندمدت
        </RtlText>
        <View style={{ gap: 10 }}>
          {(Object.keys(STUDY_TYPE_META) as StudyType[]).map((type) => {
            const mins = studyTypeBreakdown.counts[type] || 0;
            const percent = Math.round((mins / studyTypeBreakdown.total) * 100);
            const meta = STUDY_TYPE_META[type];
            return (
              <View key={type} style={{ gap: 5 }}>
                <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                  <RtlText style={{ fontWeight: '700', fontSize: 12 }}>{meta.title}</RtlText>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>
                    {formatMinutes(mins)} ({faNumber(percent)}٪)
                  </RtlText>
                </View>
                <View style={{ height: 8, borderRadius: 8, backgroundColor: colors.track, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${percent}%`, backgroundColor: meta.color, borderRadius: 8 }} />
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      {/* Major vs Minor Balance Analysis */}
      <Card style={{ gap: 14 }}>
        <SectionTitle title="تحلیل بالانس دروس ماژور و مینور" />
        <View
          style={{
            flexDirection: 'row-reverse',
            alignItems: 'center',
            gap: 12,
            backgroundColor:
              balance.status === 'balanced'
                ? colors.tealSoft
                : balance.status === 'major_deficit'
                  ? colors.redSoft
                  : colors.orangeSoft,
            padding: 12,
            borderRadius: 14,
          }}>
          <Icon
            android={balance.status === 'balanced' ? 'balance' : 'warning'}
            ios={balance.status === 'balanced' ? 'scale.3d' : 'exclamationmark.triangle.fill'}
            color={
              balance.status === 'balanced'
                ? colors.teal
                : balance.status === 'major_deficit'
                  ? colors.red
                  : colors.orange
            }
            size={26}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 13 }}>{balance.headline}</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              ماژور: {faNumber(balance.majorPercentage)}٪ (هدف: ۶۸٪) • مینور: {faNumber(balance.minorPercentage)}٪ (هدف: ۳۲٪)
            </RtlText>
          </View>
        </View>

        <View style={{ height: 16, borderRadius: 10, overflow: 'hidden', flexDirection: 'row-reverse' }}>
          <View style={{ width: `${balance.majorPercentage || 50}%`, backgroundColor: colors.primary }} />
          <View style={{ width: `${balance.minorPercentage || 50}%`, backgroundColor: colors.teal }} />
        </View>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
            <RtlText style={{ fontSize: 11, fontWeight: '800' }}>دروس ماژور ({formatMinutes(balance.majorMinutes)})</RtlText>
          </View>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.teal }} />
            <RtlText style={{ fontSize: 11, fontWeight: '800' }}>دروس مینور ({formatMinutes(balance.minorMinutes)})</RtlText>
          </View>
        </View>

        <RtlText style={{ color: colors.text, fontSize: 11.5, lineHeight: 20 }}>
          {balance.recommendation}
        </RtlText>
      </Card>

      {/* Study Speed Matrix */}
      <Card style={{ gap: 14 }}>
        <SectionTitle title="ماتریس سرعت مطالعه و حل تست" />
        <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
          <View style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 10, alignItems: 'center', gap: 4 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>میانگین سرعت متن</RtlText>
            <RtlText style={{ fontWeight: '900', fontSize: 15, color: colors.primary }}>
              {faNumber(paceSummary.overallReadingPace)} ص/ساعت
            </RtlText>
          </View>
          <View style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 10, alignItems: 'center', gap: 4 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>سرعت حل تست</RtlText>
            <RtlText style={{ fontWeight: '900', fontSize: 15, color: colors.teal }}>
              {faNumber(paceSummary.overallTestPace)} تست/ساعت
            </RtlText>
          </View>
          <View style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 10, alignItems: 'center', gap: 4 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>زمان هر تست</RtlText>
            <RtlText style={{ fontWeight: '900', fontSize: 15, color: colors.orange }}>
              {faNumber(paceSummary.overallSecondsPerQuestion)} ثانیه
            </RtlText>
          </View>
        </View>

        <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
          {paceSummary.paceAdvice}
        </RtlText>
      </Card>

      {/* Weekly Plan Details */}
      <SectionTitle title="ریز عملکرد هفته‌های برنامه" />
      {weeklyPlans(days).slice(0, 8).map((week) => {
        const weekDays = week.days;
        const actual = state.studyLogs
          .filter((log) => weekDays.some((day) => (log.studiedIso ? log.studiedIso === day.isoDate : day.id === log.dayId)))
          .reduce((sum, item) => sum + item.durationMinutes, 0);
        const percent = week.plannedMinutes ? Math.min(1, actual / week.plannedMinutes) : 0;
        return (
          <Card key={week.week} style={{ paddingVertical: 13, elevation: 0 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ gap: 3 }}>
                <RtlText style={{ fontWeight: '900' }}>هفته {faNumber(week.week)}</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {persianShortDate(week.startIso)} تا {persianShortDate(week.endIso)}
                </RtlText>
              </View>
              <RtlText style={{ color: percent >= 0.8 ? colors.teal : colors.primary, fontWeight: '900' }}>
                {faNumber(Math.round(percent * 100))}٪ ({formatMinutes(actual)})
              </RtlText>
            </View>
            <View style={{ height: 8, backgroundColor: colors.track, borderRadius: 10, overflow: 'hidden' }}>
              <View
                style={{
                  width: `${percent * 100}%`,
                  height: '100%',
                  backgroundColor: percent >= 0.8 ? colors.teal : colors.primary,
                  borderRadius: 10,
                }}
              />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
