import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { PartCard, ReviewRow } from '@/components/plan-cards';
import { Card, Header, Icon, PrimaryButton, ProgressRing, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { daysBetweenIso, faNumber, formatClock, formatMinutes, persianLongDate } from '@/lib/format';
import { analyzeBurnoutRisk, calculateStudyStreak } from '@/lib/clinical-insights';
import { getMissedParts } from '@/lib/missed';
import { isReportable, STUDY_DAYS } from '@/lib/plan';
import { buildReviewEvents, isActionable, reviewsForDate } from '@/lib/reviews';
import { buildWidgetSnapshot, syncWidgetSnapshot } from '@/lib/widget-service';
import type { DutyStatus } from '@/types/app';

const HABITS = [
  { id: 'phone', label: 'موبایل دور از دسترس', android: 'phonelink_off' as const, ios: 'iphone.slash' as const },
  { id: 'water', label: 'آب و استراحت', android: 'water_drop' as const, ios: 'drop.fill' as const },
  { id: 'errors', label: 'مرور دفتر خطا', android: 'fact_check' as const, ios: 'checklist' as const },
];

export default function HomeScreen() {
  const { state, toggleDailyHabit, setDayDutyMode } = useAppState();
  const { colors } = useAppTheme();
  const { days, today, todayState } = usePlan();
  const [activeWidgetTab, setActiveWidgetTab] = useState<'daily' | 'exam' | 'catchup'>('daily');
  const [widgetSynced, setWidgetSynced] = useState(false);

  const currentDay = todayState.kind === 'running' ? todayState.day : null;
  const currentIndex = todayState.kind === 'running' ? todayState.index : todayState.kind === 'after' ? days.length - 1 : -1;

  const completedScore = days.reduce((sum, day) => {
    if (day.plannedMinutes <= 0) return sum;
    const status = state.dayStatus[String(day.id)];
    return sum + (status === 'انجام‌شده' ? 1 : status === 'نیمه‌انجام' ? 0.5 : 0);
  }, 0);
  const progress = completedScore / STUDY_DAYS;
  const todayLogs = currentDay ? state.studyLogs.filter((item) => item.dayId === currentDay.id) : [];
  const todayMinutes = todayLogs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const todayReviews = state.reviewLogs.filter((item) => item.reviewedAt.slice(0, 10) === today).length;
  const todayTests = todayLogs.reduce((sum, item) => sum + item.tests, 0);
  const habitDone = state.dailyHabits[today] ?? [];

  const streakSummary = useMemo(
    () => calculateStudyStreak(state.studyLogs, state.dayDutyMode ?? {}, today),
    [state.studyLogs, state.dayDutyMode, today],
  );
  const streak = streakSummary.currentStreak;
  const burnout = useMemo(() => analyzeBurnoutRisk(state.studyLogs, today), [state.studyLogs, today]);
  const dueFlashcardsCount = useMemo(
    () => state.flashcards.filter((c) => c.dueIso <= today).length,
    [state.flashcards, today],
  );

  const events = useMemo(
    () => buildReviewEvents(days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets),
    [days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets],
  );
  const dueToday = useMemo(() => events.filter(isActionable), [events]);
  const todayEvents = useMemo(() => reviewsForDate(events, today, today).filter(isActionable), [events, today]);
  const missedParts = getMissedParts(days, state.studyLogs, today, state.dayDutyMode);
  const focusPart = currentDay?.parts.find(isReportable);

  // Active target exam calculation
  const activeExam =
    state.examTargets.find((e) => e.id === state.settings.targetExamId) ||
    state.examTargets.find((e) => e.isPrimary) ||
    state.examTargets[0];
  const examDaysLeft = activeExam ? Math.max(0, daysBetweenIso(today, activeExam.dateIso)) : 0;

  async function handleSyncWidgets() {
    const snapshot = buildWidgetSnapshot(state, days, dueToday.length, missedParts.length);
    const success = await syncWidgetSnapshot(snapshot);
    setWidgetSynced(true);
    setTimeout(() => setWidgetSynced(false), 2500);
    if (success) {
      Alert.alert(
        'ویجت‌ها همگام‌سازی شدند',
        'اطلاعات زنده پیشرفت روز، پارت در حال مطالعه و شمارش معکوس آزمون روی ویجت‌های دستگاه ذخیره شد.',
      );
    }
  }

  return (
    <Screen>
      <Header
        title={`سلام ${state.settings.name}`}
        subtitle={`امروز ${currentDay?.dayName ?? ''} ${persianLongDate(today)}`.trim()}
        icon={
          <Pressable onPress={() => router.push('/errors')} style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="psychology" ios="brain.head.profile" color={colors.primary} size={25} />
          </Pressable>
        }
      />

      {/* Target Exam Countdown Banner */}
      {activeExam ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: `${colors.primary}44`, paddingVertical: 12 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon android="military_tech" ios="medal.fill" color="#FFFFFF" size={20} />
              </View>
              <View style={{ gap: 2 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 13 }}>{activeExam.title}</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>{activeExam.persianDate || activeExam.dateIso}</RtlText>
              </View>
            </View>
            <View style={{ backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
              <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 13 }}>
                {faNumber(examDaysLeft)} روز باقی‌مانده
              </RtlText>
            </View>
          </View>
        </Card>
      ) : null}

      {/* Quick Tools Hub */}
      <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
        {[
          { label: 'فلش‌کارت', badge: dueFlashcardsCount > 0 ? faNumber(dueFlashcardsCount) : '', icon: 'style' as const, route: '/flashcards' as const, color: colors.teal },
          { label: 'آزمون تراز', badge: '', icon: 'assignment' as const, route: '/mock-exams' as const, color: colors.primary },
          { label: 'دستیار AI', badge: '', icon: 'auto_awesome' as const, route: '/copilot' as const, color: colors.orange },
          { label: 'دفتر خطا', badge: state.testErrors.filter((e) => e.status !== 'رفع‌شده').length > 0 ? faNumber(state.testErrors.filter((e) => e.status !== 'رفع‌شده').length) : '', icon: 'fact_check' as const, route: '/errors' as const, color: colors.red },
        ].map((tool) => (
          <Pressable
            key={tool.route}
            onPress={() => router.push(tool.route)}
            style={{
              flex: 1,
              backgroundColor: colors.surface,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              paddingVertical: 11,
              alignItems: 'center',
              gap: 5,
            }}>
            <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: `${tool.color}18`, alignItems: 'center', justifyContent: 'center' }}>
              <Icon android={tool.icon} ios="sparkles" color={tool.color} size={19} />
            </View>
            <RtlText numberOfLines={1} style={{ fontSize: 10, fontWeight: '900' }}>
              {tool.label}{tool.badge ? ` (${tool.badge})` : ''}
            </RtlText>
          </Pressable>
        ))}
      </View>

      {/* Day Status Mode Switcher (School/Teaching, Family/Holiday, Full-Time Study) */}
      <Card style={{ gap: 10, paddingVertical: 12 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 7 }}>
            <Icon android="school" ios="graduationcap.fill" color={colors.teal} size={19} />
            <RtlText style={{ fontWeight: '900', fontSize: 13 }}>وضعیت امروز (تثبیت استریک و هماهنگی کار/خانواده)</RtlText>
          </View>
          {streakSummary.frozenDaysCount > 0 ? (
            <RtlText style={{ color: colors.teal, fontSize: 10, fontWeight: '800' }}>
              🛡 {faNumber(streakSummary.frozenDaysCount)} روز تثبیت استریک
            </RtlText>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
          {(
            [
              { key: 'normal', label: 'مطالعه تمام‌وقت' },
              { key: 'on_call', label: 'مدرسه و تدریس' },
              { key: 'rest', label: 'خانواده و تعطیل' },
            ] as { key: DutyStatus; label: string }[]
          ).map((mode) => {
            const active = streakSummary.todayDuty === mode.key;
            return (
              <Pressable
                key={mode.key}
                onPress={() => {
                  void setDayDutyMode(today, mode.key, currentDay?.id).then(() => {
                    if (mode.key === 'on_call') {
                      Alert.alert(
                        'ثبت روز مدرسه و تدریس',
                        'زنجیره مطالعه (استریک) شما برای امروز کاملاً تثبیت شد و بدون عذاب وجدان می‌توانید به امور تدریس و مشاوره مدارس بپردازید. برنامه ۱۱۴ روزه بدون هیچ تغییری ثابت حفظ می‌شود.',
                      );
                    } else if (mode.key === 'rest') {
                      Alert.alert(
                        'ثبت روز خانواده و تعطیل',
                        'روز خانواده و تعطیل ثبت شد. زنجیره مطالعه حفظ می‌شود تا با آرامش خاطر در کنار خانواده باشید. هیچ تغییری در تقویم اصلی داده نمی‌شود.',
                      );
                    }
                  });
                }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 11,
                  alignItems: 'center',
                  backgroundColor: active ? colors.teal : colors.background,
                  borderWidth: 1,
                  borderColor: active ? colors.teal : colors.border,
                }}>
                <RtlText style={{ color: active ? '#FFFFFF' : colors.secondaryText, fontSize: 11, fontWeight: '800' }}>
                  {mode.label}
                </RtlText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Burnout Early Warning Banner */}
      {burnout.level !== 'healthy' ? (
        <Card
          style={{
            backgroundColor: burnout.level === 'burnout_risk' ? colors.redSoft : colors.orangeSoft,
            borderColor: burnout.level === 'burnout_risk' ? colors.red : colors.orange,
            gap: 6,
          }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
            <Icon
              android="health_and_safety"
              ios="heart.text.square.fill"
              color={burnout.level === 'burnout_risk' ? colors.red : colors.orange}
              size={22}
            />
            <RtlText
              style={{
                fontWeight: '900',
                fontSize: 13,
                color: burnout.level === 'burnout_risk' ? colors.red : colors.orange,
              }}>
              {burnout.headline}
            </RtlText>
          </View>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
            {burnout.recommendation} (میانگین انرژی: {faNumber(burnout.avgEnergy)} • تمرکز: {faNumber(burnout.avgFocus)})
          </RtlText>
        </Card>
      ) : null}

      {focusPart && currentDay ? (
        <Pressable onPress={() => router.push({ pathname: '/focus', params: { dayId: String(currentDay.id), task: String(focusPart.task) } })}>
          <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary, overflow: 'hidden', paddingVertical: 19 }}>
            <View style={{ position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: '#FFFFFF', opacity: 0.08, left: -45, top: -70 }} />
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 13 }}>
              <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.17)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon android="center_focus_strong" ios="scope" color="#FFFFFF" size={29} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <RtlText style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 18 }}>شروع جلسه تمرکز</RtlText>
                <RtlText numberOfLines={1} style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12 }}>{focusPart.course} • تایمر هوشمند</RtlText>
              </View>
              <Icon android="arrow_back" ios="chevron.left" color="#FFFFFF" size={22} />
            </View>
          </Card>
        </Pressable>
      ) : null}

      <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 20 }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <ProgressRing value={progress} size={106} />
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>پیشرفت کل دوره</RtlText>
        </View>
        <View style={{ flex: 1, gap: 14 }}>
          <View style={{ gap: 2 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>روزهای انجام‌شده</RtlText>
            <RtlText style={{ fontSize: 20, fontWeight: '900' }}>{faNumber(completedScore, 1)} از {faNumber(STUDY_DAYS)}</RtlText>
          </View>
          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <View style={{ gap: 2 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>زنجیره پیوستگی مطالعه</RtlText>
            <RtlText style={{ fontSize: 20, fontWeight: '900', color: colors.orange }}>{streak > 0 ? `${faNumber(streak)} روز متوالی` : 'شروع زنجیره جدید'}</RtlText>
          </View>
        </View>
      </Card>

      {/* Requirement 6: Practical Home Screen Widgets Hub */}
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
            <Icon android="widgets" ios="square.grid.2x2" color={colors.primary} size={22} />
            <RtlText style={{ fontWeight: '900', fontSize: 14 }}>ویجت‌های کاربردی صفحه اصلی گوشی</RtlText>
          </View>
          <Pressable
            onPress={() => void handleSyncWidgets()}
            style={{
              backgroundColor: widgetSynced ? colors.tealSoft : colors.primarySoft,
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 8,
            }}>
            <RtlText style={{ color: widgetSynced ? colors.teal : colors.primary, fontSize: 10, fontWeight: '800' }}>
              {widgetSynced ? '✓ بروزرسانی شد' : 'همگام‌سازی'}
            </RtlText>
          </Pressable>
        </View>

        {/* Widget Selector Pills */}
        <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
          {[
            { key: 'daily' as const, label: 'خلاصه روزانه (۲×۲)' },
            { key: 'exam' as const, label: 'روزشمار آزمون (۴×۱)' },
            { key: 'catchup' as const, label: 'فرماندهی بحران (۴×۲)' },
          ].map((w) => (
            <Pressable
              key={w.key}
              onPress={() => setActiveWidgetTab(w.key)}
              style={{
                flex: 1,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: activeWidgetTab === w.key ? colors.primary : colors.background,
                alignItems: 'center',
              }}>
              <RtlText style={{ color: activeWidgetTab === w.key ? '#FFFFFF' : colors.secondaryText, fontSize: 10, fontWeight: '800' }}>
                {w.label}
              </RtlText>
            </Pressable>
          ))}
        </View>

        {/* Live Widget Simulation Container */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderWidth: 1.5,
            borderColor: colors.border,
            borderRadius: 18,
            padding: 14,
            gap: 8,
            shadowColor: '#000',
            shadowOpacity: 0.05,
            shadowRadius: 8,
            elevation: 1,
          }}>
          {activeWidgetTab === 'daily' ? (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <ProgressRing value={currentDay && currentDay.plannedMinutes > 0 ? todayMinutes / currentDay.plannedMinutes : 0} size={54} />
              <View style={{ flex: 1, gap: 3, paddingRight: 10 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 13 }}>امروز: {formatMinutes(todayMinutes)} مطالعه</RtlText>
                <RtlText numberOfLines={1} style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {focusPart ? `${focusPart.course}: ${focusPart.title}` : 'همه پارت‌ها انجام شد'}
                </RtlText>
              </View>
              <View style={{ backgroundColor: colors.orangeSoft, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8 }}>
                <RtlText style={{ color: colors.orange, fontWeight: '900', fontSize: 10 }}>🔥 {faNumber(streak)} روز</RtlText>
              </View>
            </View>
          ) : activeWidgetTab === 'exam' ? (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon android="alarm" ios="timer" color="#FFFFFF" size={18} />
                </View>
                <View style={{ gap: 2 }}>
                  <RtlText style={{ fontWeight: '900', fontSize: 13 }}>{activeExam?.title || 'کنکور ارشد'}</RtlText>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>{activeExam?.persianDate}</RtlText>
                </View>
              </View>
              <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}>
                <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 13 }}>
                  {faNumber(examDaysLeft)} روز تا آزمون
                </RtlText>
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 13 }}>اتاق فرماندهی جبرانی</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {faNumber(dueToday.length)} مرور سررسید • {faNumber(missedParts.length)} پارت جاافتاده
                </RtlText>
              </View>
              <PrimaryButton
                title="جبران سریع"
                onPress={() => router.navigate('/missed')}
              />
            </View>
          )}
        </View>
      </Card>

      <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
        <Card style={{ flex: 1, gap: 5, paddingVertical: 14 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>زمان مطالعه امروز</RtlText>
          <RtlText style={{ fontSize: 20, fontWeight: '900', color: colors.primary }}>{formatClock(todayMinutes)}</RtlText>
        </Card>
        <Card style={{ flex: 1, gap: 5, paddingVertical: 14 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>تست‌های امروز</RtlText>
          <RtlText style={{ fontSize: 20, fontWeight: '900', color: colors.teal }}>{faNumber(todayTests)}</RtlText>
        </Card>
        <Card style={{ flex: 1, gap: 5, paddingVertical: 14 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>مرورهای ثبت‌شده</RtlText>
          <RtlText style={{ fontSize: 20, fontWeight: '900', color: colors.blue }}>{faNumber(todayReviews)}</RtlText>
        </Card>
      </View>

      <Pressable onPress={() => router.navigate('/missed')}>
        <Card style={{ backgroundColor: missedParts.length > 0 ? colors.redSoft : colors.tealSoft, borderColor: missedParts.length > 0 ? colors.red : colors.teal }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
              <Icon android={missedParts.length > 0 ? 'event_busy' : 'done_all'} ios={missedParts.length > 0 ? 'calendar.badge.exclamationmark' : 'checkmark.circle.fill'} color={missedParts.length > 0 ? colors.red : colors.teal} size={23} />
              <View style={{ gap: 2 }}>
                <RtlText style={{ fontWeight: '900' }}>پارت‌های جاافتاده</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{missedParts.length > 0 ? `${faNumber(missedParts.length)} پارت از روزهای گذشته باقی مانده است.` : 'هیچ پارت جاافتاده‌ای ندارید؛ عالی است!'}</RtlText>
              </View>
            </View>
            <View style={{ minWidth: 39, height: 39, paddingHorizontal: 8, borderRadius: 14, backgroundColor: missedParts.length > 0 ? colors.red : colors.teal, alignItems: 'center', justifyContent: 'center' }}>
              <RtlText style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 14, fontVariant: ['tabular-nums'] }}>{faNumber(missedParts.length)}</RtlText>
            </View>
            <Icon android="chevron_left" ios="chevron.left" color={colors.mutedText} size={19} />
          </View>
        </Card>
      </Pressable>

      <SectionTitle title="چک‌لیست موفقیت امروز" action={<RtlText style={{ color: colors.teal, fontSize: 12, fontWeight: '900' }}>{faNumber(habitDone.length)} از {faNumber(HABITS.length)}</RtlText>} />
      <Card style={{ gap: 5, paddingVertical: 8 }}>
        {HABITS.map((habit, index) => {
          const done = habitDone.includes(habit.id);
          return (
            <Pressable key={habit.id} onPress={() => void toggleDailyHabit(today, habit.id)} style={({ pressed }) => ({ flexDirection: 'row-reverse', alignItems: 'center', minHeight: 53, gap: 11, borderBottomWidth: index < HABITS.length - 1 ? 1 : 0, borderBottomColor: colors.divider, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 36, height: 36, borderRadius: 13, backgroundColor: done ? colors.tealSoft : colors.background, alignItems: 'center', justifyContent: 'center' }}>
                <Icon android={done ? 'check_circle' : habit.android} ios={done ? 'checkmark.circle.fill' : habit.ios} color={done ? colors.teal : colors.mutedText} size={21} />
              </View>
              <RtlText style={{ flex: 1, fontWeight: '800', color: done ? colors.teal : colors.text, textDecorationLine: done ? 'line-through' : 'none' }}>{habit.label}</RtlText>
            </Pressable>
          );
        })}
      </Card>

      {todayState.kind === 'before' ? (
        <>
          <SectionTitle title="روز آماده‌سازی" action={<RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>شروع: {persianLongDate(days[0].isoDate)}</RtlText>} />
          <Card style={{ borderRightWidth: 4, borderRightColor: colors.teal, gap: 14 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon android="event_available" ios="calendar.badge.checkmark" color={colors.teal} size={29} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <RtlText style={{ color: colors.teal, fontWeight: '900', fontSize: 16 }}>{todayState.daysUntil === 1 ? 'برنامه از فردا شروع می‌شود' : `${faNumber(todayState.daysUntil)} روز تا شروع برنامه`}</RtlText>
                <RtlText selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21 }}>روز اول برنامه {days[0].dayName} {persianLongDate(days[0].isoDate)} است و {faNumber(days.length)} روز ادامه دارد.</RtlText>
              </View>
            </View>
          </Card>
          <PrimaryButton title="مشاهده برنامه روز اول" icon={<Icon android="calendar_month" ios="calendar" color="#FFFFFF" size={23} />} onPress={() => router.navigate('/plan')} />
        </>
      ) : null}

      {todayState.kind === 'after' ? (
        <Card style={{ borderRightWidth: 4, borderRightColor: colors.teal, gap: 8 }}>
          <RtlText style={{ color: colors.teal, fontWeight: '900', fontSize: 16 }}>برنامه به پایان رسید</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21 }}>مرورهای فاصله‌دار (تا ۳ ماه پس از مطالعه) همچنان در بخش «مرورها» زمان‌بندی می‌شوند.</RtlText>
        </Card>
      ) : null}

      {currentDay ? (
        <>
          <SectionTitle title="برنامه امروز" action={<RtlText selectable style={{ color: colors.secondaryText, fontSize: 12 }}>روز {faNumber(currentDay.id)} • {currentDay.dayName}، {currentDay.persianDate}</RtlText>} />
          {currentDay.isCatchupDay ? (
            <Card style={{ borderRightWidth: 4, borderRightColor: colors.red, gap: 8 }}>
              <RtlText style={{ fontWeight: '900', fontSize: 16 }}>روز جبرانی</RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21 }}>
                {missedParts.length > 0 ? `${faNumber(missedParts.length)} پارت جاافتاده دارید؛ امروز وقت جبران آن‌ها و مرورهای عقب‌افتاده است.` : 'پارت جاافتاده‌ای ندارید؛ امروز را به مرور و تست اختصاص دهید.'}
              </RtlText>
            </Card>
          ) : (
            currentDay.parts.map((part) => <PartCard key={`${currentDay.id}-${part.task}`} dayId={currentDay.id} part={part} logs={todayLogs} />)
          )}
        </>
      ) : null}

      {todayEvents.length > 0 || dueToday.length > 0 ? (
        <>
          <SectionTitle
            title="مرورهای فاصله‌دار"
            action={<Pressable onPress={() => router.navigate('/reviews')}><RtlText style={{ color: colors.orange, fontSize: 12, fontWeight: '900' }}>{faNumber(dueToday.length)} سررسید</RtlText></Pressable>}
          />
          {dueToday.slice(0, 6).map((event) => <ReviewRow key={event.key} event={event} />)}
          {dueToday.length > 6 ? (
            <PrimaryButton secondary title={`مشاهده همه (${faNumber(dueToday.length)})`} onPress={() => router.navigate('/reviews')} />
          ) : null}
        </>
      ) : null}

      {currentDay && !currentDay.isCatchupDay && focusPart ? (
        <PrimaryButton
          title="شروع مطالعه امروز"
          icon={<Icon android="play_arrow" ios="play.fill" color="#FFFFFF" size={23} />}
          onPress={() => {
            const next = currentDay.parts.find((part) => isReportable(part) && !todayLogs.some((log) => log.task === part.task)) ?? focusPart;
            router.push({ pathname: '/study/[dayId]', params: { dayId: String(currentDay.id), task: String(next.task) } });
          }}
        />
      ) : null}
    </Screen>
  );
}
