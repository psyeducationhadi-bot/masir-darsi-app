import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';

import { PartCard, ReviewRow } from '@/components/plan-cards';
import { Card, Header, Icon, PrimaryButton, ProgressRing, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { addDays, daysBetweenIso, faNumber, formatMinutes, persianLongDate, weekdayName } from '@/lib/format';
import { isoToJalali, JALALI_MONTHS, jalaliMonthLength, jalaliToIso, weekdayIndex } from '@/lib/jalali';
import { calculateFloatingPace } from '@/lib/plan';
import { buildReviewEvents, reviewCountsByDate, reviewsForDate } from '@/lib/reviews';
import type { CustomPlanPart, DutyStatus } from '@/types/app';

const WEEK_HEADS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export default function PlanScreen() {
  const { state, saveCustomDayParts, resetDayParts, setDayDutyMode } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();
  const [selected, setSelected] = useState(today);
  const initial = isoToJalali(today);
  const [view, setView] = useState({ jy: initial.jy, jm: initial.jm });
  const [showBudget, setShowBudget] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);

  // New task form inside edit modal
  const [newTaskCourse, setNewTaskCourse] = useState(seedData.courses[0].name);
  const [newTaskTopic, setNewTaskTopic] = useState('');
  const [newTaskDuration, setNewTaskDuration] = useState('60');

  // Existing task inline editing
  const [editingTaskNum, setEditingTaskNum] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingDuration, setEditingDuration] = useState('60');

  const dayByIso = useMemo(() => new Map(days.map((day) => [day.isoDate, day])), [days]);
  const events = useMemo(
    () => buildReviewEvents(days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets),
    [days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets],
  );
  const counts = useMemo(() => reviewCountsByDate(events), [events]);

  const day = dayByIso.get(selected);
  const logs = day ? state.studyLogs.filter((item) => item.dayId === day.id) : [];
  const doneMinutes = logs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const progress = day && day.plannedMinutes > 0 ? Math.min(1, doneMinutes / day.plannedMinutes) : 0;
  const status = day ? state.dayStatus[String(day.id)] ?? 'انجام‌نشده' : '';
  const dayReviews = reviewsForDate(events, selected, today);
  const budget = day ? ((seedData as { budgets?: Record<string, string[]> }).budgets)?.[day.block] : undefined;

  // Active target exam and floating schedule
  const activeExam =
    state.examTargets.find((e) => e.id === state.settings.targetExamId) ||
    state.examTargets.find((e) => e.isPrimary) ||
    state.examTargets[0];

  const floatingPace = useMemo(() => {
    if (!activeExam) return null;
    const completedDays = Object.values(state.dayStatus).filter((s) => s === 'انجام‌شده').length;
    return calculateFloatingPace(activeExam.dateIso, today, completedDays);
  }, [activeExam, state.dayStatus, today]);

  const monthStart = jalaliToIso(view.jy, view.jm, 1);
  const offset = weekdayIndex(monthStart);
  const length = jalaliMonthLength(view.jy, view.jm);
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length }, (_, i) => jalaliToIso(view.jy, view.jm, i + 1))];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  function moveMonth(delta: number) {
    setView((current) => {
      let jm = current.jm + delta;
      let jy = current.jy;
      if (jm > 12) { jm = 1; jy += 1; }
      if (jm < 1) { jm = 12; jy -= 1; }
      return { jy, jm };
    });
  }

  function goTo(iso: string) {
    setSelected(iso);
    const j = isoToJalali(iso);
    setView({ jy: j.jy, jm: j.jm });
  }

  // Handle adding custom task to day
  async function handleAddTask() {
    if (!day) return;
    if (!newTaskTopic.trim()) {
      Alert.alert('خطا', 'لطفاً نام مبحث را وارد کنید.');
      return;
    }
    const currentParts = (day.parts as CustomPlanPart[]);
    const nextTaskNum = currentParts.length + 1;
    const newPart: CustomPlanPart = {
      task: nextTaskNum,
      slot: 'c',
      kind: 'study',
      course: newTaskCourse,
      topic: newTaskTopic.trim(),
      detail: 'سفارشی‌شده توسط داوطلب',
      title: `${newTaskTopic.trim()} — ${newTaskCourse}`,
      duration: Math.max(15, Number(newTaskDuration) || 60),
      isCustom: true,
    };
    await saveCustomDayParts(day.id, [...currentParts, newPart]);
    setNewTaskTopic('');
    Alert.alert('موفق', 'پارت جدید به برنامه این روز افزوده شد.');
  }

  // Handle editing an existing task
  function handleStartEditTask(task: CustomPlanPart) {
    setEditingTaskNum(task.task);
    setEditingTitle(task.title);
    setEditingDuration(String(task.duration));
  }

  async function handleUpdateTask(taskIndex: number) {
    if (!day) return;
    const updated = (day.parts as CustomPlanPart[]).map((p) => {
      if (p.task === taskIndex) {
        const nextTitle = editingTitle.trim() || p.title;
        return {
          ...p,
          title: nextTitle,
          topic: nextTitle,
          duration: Math.max(15, Number(editingDuration) || p.duration),
          isCustom: true,
        };
      }
      return p;
    });
    await saveCustomDayParts(day.id, updated);
    setEditingTaskNum(null);
  }

  // Handle deleting a task
  async function handleDeleteTask(taskIndex: number) {
    if (!day) return;
    if (editingTaskNum === taskIndex) setEditingTaskNum(null);
    const filtered = (day.parts as CustomPlanPart[])
      .filter((p) => p.task !== taskIndex)
      .map((p, idx) => ({ ...p, task: idx + 1 }));
    await saveCustomDayParts(day.id, filtered);
  }

  // Handle resetting day to seedData
  async function handleResetDay() {
    if (!day) return;
    await resetDayParts(day.id);
    Alert.alert('بازنشانی شد', 'برنامه این روز به نسخه اولیه PDF بازگشت.');
  }

  const isDayCustomized = Boolean(day && state.customPlanParts[String(day.id)]);

  return (
    <Screen>
      <Header
        title="برنامه و تقویم"
        subtitle={`${persianLongDate(days[0].isoDate)} تا ${persianLongDate(days[days.length - 1].isoDate)} • ${faNumber(days.length)} روز`}
      />

      {/* Floating Target Exam Pace Banner */}
      {activeExam && floatingPace ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: `${colors.primary}44`, gap: 8 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon android="flag" ios="flag.fill" color="#FFFFFF" size={20} />
              </View>
              <View style={{ gap: 2 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 14 }}>{activeExam.title}</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{activeExam.persianDate || activeExam.dateIso}</RtlText>
              </View>
            </View>
            <View style={{ backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
              <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 12 }}>
                {faNumber(floatingPace.daysLeftToExam)} روز تا آزمون
              </RtlText>
            </View>
          </View>
          <RtlText style={{ color: colors.text, fontSize: 12, lineHeight: 20 }}>
            {floatingPace.message}
          </RtlText>
        </Card>
      ) : null}

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => moveMonth(-1)} style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="chevron_right" ios="chevron.right" color={colors.primary} size={22} />
          </Pressable>
          <Pressable onPress={() => goTo(today)} style={{ alignItems: 'center', gap: 2 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 18, textAlign: 'center' }}>{JALALI_MONTHS[view.jm - 1]} {faNumber(view.jy)}</RtlText>
            <RtlText style={{ color: colors.primary, fontSize: 10, fontWeight: '800', textAlign: 'center' }}>رفتن به امروز</RtlText>
          </Pressable>
          <Pressable onPress={() => moveMonth(1)} style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="chevron_left" ios="chevron.left" color={colors.primary} size={22} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row-reverse' }}>
          {WEEK_HEADS.map((head, index) => (
            <RtlText key={head} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '800', color: index === 6 ? colors.red : colors.secondaryText }}>{head}</RtlText>
          ))}
        </View>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={{ flexDirection: 'row-reverse', gap: 4 }}>
            {row.map((iso, cellIndex) => {
              if (!iso) return <View key={cellIndex} style={{ flex: 1, height: 52 }} />;
              const planDay = dayByIso.get(iso);
              const reviewCount = counts.get(iso) ?? 0;
              const isSelected = iso === selected;
              const isToday = iso === today;
              const dayStatus = planDay ? state.dayStatus[String(planDay.id)] : undefined;
              const dot = dayStatus === 'انجام‌شده' ? colors.teal : dayStatus === 'نیمه‌انجام' ? colors.yellow : planDay ? (planDay.isCatchupDay ? colors.red : colors.primary) : 'transparent';
              return (
                <Pressable
                  key={iso}
                  onPress={() => setSelected(iso)}
                  style={{ flex: 1, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: isSelected ? colors.primary : planDay ? colors.primarySoft : 'transparent', borderWidth: isToday ? 2 : 0, borderColor: colors.orange }}>
                  <RtlText style={{ textAlign: 'center', fontWeight: '800', fontSize: 14, color: isSelected ? '#FFFFFF' : weekdayIndex(iso) === 6 ? colors.red : colors.text }}>{faNumber(isoToJalali(iso).jd)}</RtlText>
                  <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                    {planDay ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isSelected ? '#FFFFFF' : dot }} /> : null}
                    {reviewCount > 0 ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isSelected ? '#FFE1B8' : colors.orange }} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row-reverse', gap: 14, flexWrap: 'wrap', paddingTop: 4 }}>
          {[{ c: colors.primary, t: 'روز برنامه' }, { c: colors.teal, t: 'انجام‌شده' }, { c: colors.orange, t: 'مرور سررسید' }].map((item) => (
            <View key={item.t} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.c }} />
              <RtlText style={{ fontSize: 10, color: colors.secondaryText }}>{item.t}</RtlText>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => goTo(addDays(selected, -1))} style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon android="chevron_right" ios="chevron.right" color={colors.primary} size={24} />
        </Pressable>
        <View style={{ alignItems: 'center', gap: 3 }}>
          <RtlText style={{ fontWeight: '900', fontSize: 19, textAlign: 'center' }}>{weekdayName(selected)}{selected === today ? ' (امروز)' : ''}</RtlText>
          <RtlText style={{ color: colors.secondaryText, textAlign: 'center' }}>{persianLongDate(selected)}{day ? ` • روز ${faNumber(day.id)} برنامه` : ''}</RtlText>
        </View>
        <Pressable onPress={() => goTo(addDays(selected, 1))} style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon android="chevron_left" ios="chevron.left" color={colors.primary} size={24} />
        </Pressable>
      </View>

      {day ? (
        <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
          {(
            [
              { key: 'normal', label: 'مطالعه تمام‌وقت' },
              { key: 'on_call', label: 'مدرسه و کلاس' },
              { key: 'rest', label: 'خانواده و تعطیل' },
            ] as { key: DutyStatus; label: string }[]
          ).map((mode) => {
            const currentMode = state.dayDutyMode?.[selected] ?? 'normal';
            const active = currentMode === mode.key;
            return (
              <Pressable
                key={mode.key}
                onPress={() => {
                  void setDayDutyMode(selected, mode.key, day.id);
                }}
                style={{
                  flex: 1,
                  paddingVertical: 7,
                  borderRadius: 11,
                  alignItems: 'center',
                  backgroundColor: active ? colors.teal : colors.surface,
                  borderWidth: 1,
                  borderColor: active ? colors.teal : colors.border,
                }}>
                <RtlText style={{ fontSize: 10, fontWeight: '800', color: active ? '#FFFFFF' : colors.secondaryText }}>
                  {mode.label}
                </RtlText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {day ? (
        <>
          <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
            <ProgressRing value={progress} size={84} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>پیشرفت این روز • {status}</RtlText>
                {isDayCustomized ? (
                  <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                    <RtlText style={{ color: colors.primary, fontSize: 9, fontWeight: '800' }}>سفارشی‌شده</RtlText>
                  </View>
                ) : null}
              </View>
              <RtlText style={{ fontSize: 18, fontWeight: '900' }}>{formatMinutes(doneMinutes)} از {formatMinutes(day.plannedMinutes)}</RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{day.dayName} • هفته {faNumber(day.week)} • برنامه {day.block}ماه PDF</RtlText>
            </View>
          </Card>

          {/* Plan Customization Action Button */}
          <PrimaryButton
            secondary
            title="ویرایش و شخصی‌سازی سرفصل‌های این روز"
            icon={<Icon android="edit_note" ios="pencil.and.list.clipboard" color={colors.primary} size={20} />}
            onPress={() => setEditModalVisible(true)}
          />

          {day.isCatchupDay ? (
            <Card style={{ borderRightWidth: 4, borderRightColor: colors.red, gap: 8 }}>
              <RtlText style={{ fontWeight: '900', fontSize: 16 }}>روز جبرانی</RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21 }}>پارت‌های جاافتاده و مرورهای عقب‌افتاده همین هفته را جبران کنید.</RtlText>
              <PrimaryButton secondary title="فهرست جاافتاده‌ها" onPress={() => router.navigate('/missed')} />
            </Card>
          ) : (
            day.parts.map((part) => <PartCard key={`${day.id}-${part.task}`} dayId={day.id} part={part} logs={logs} />)
          )}

          {budget ? (
            <Card style={{ gap: 8 }}>
              <Pressable onPress={() => setShowBudget((value) => !value)} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
                <Icon android="list_alt" ios="list.bullet.rectangle" color={colors.primary} size={21} />
                <RtlText style={{ flex: 1, fontWeight: '800' }}>بودجه‌بندی {day.block}ماه</RtlText>
                <Icon android={showBudget ? 'expand_less' : 'expand_more'} ios={showBudget ? 'chevron.up' : 'chevron.down'} color={colors.mutedText} size={19} />
              </Pressable>
              {showBudget ? budget.map((line) => <RtlText key={line} selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 22 }}>• {line}</RtlText>) : null}
            </Card>
          ) : null}
        </>
      ) : (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <RtlText style={{ fontWeight: '900', textAlign: 'center' }}>{selected < days[0].isoDate ? 'این تاریخ پیش از شروع برنامه است' : 'این تاریخ پس از پایان برنامه است'}</RtlText>
          <PrimaryButton secondary title={selected < days[0].isoDate ? 'رفتن به روز اول' : 'رفتن به روز آخر'} onPress={() => goTo(selected < days[0].isoDate ? days[0].isoDate : days[days.length - 1].isoDate)} />
        </Card>
      )}

      <SectionTitle title="مرورهای این روز" action={<RtlText style={{ color: colors.orange, fontSize: 12, fontWeight: '900' }}>{faNumber(dayReviews.length)} مرور</RtlText>} />
      {dayReviews.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12, textAlign: 'center' }}>برای این تاریخ مروری چیده نشده است.</RtlText>
        </Card>
      ) : (
        dayReviews.slice(0, 40).map((event) => <ReviewRow key={event.key} event={event} showDate={false} />)
      )}

      {/* Plan Day Customization Modal */}
      {day ? (
        <Modal visible={editModalVisible} transparent animationType="slide">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
            <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 14, maxHeight: '85%' }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <RtlText style={{ fontWeight: '900', fontSize: 17 }}>سفارشی‌سازی سرفصل‌های روز {faNumber(day.id)}</RtlText>
                <Pressable onPress={() => setEditModalVisible(false)}>
                  <Icon android="close" ios="xmark" color={colors.text} size={24} />
                </Pressable>
              </View>

              <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                می‌توانید پارت‌های این روز را کم یا زیاد کنید یا مدت مطالعه هر مبحث را طبق نیاز خود تغییر دهید.
              </RtlText>

              {/* Current parts list */}
              <View style={{ gap: 8 }}>
                {day.parts.map((p) => {
                  const isEditing = editingTaskNum === p.task;
                  return (
                    <View key={p.task} style={{ backgroundColor: colors.background, padding: 10, borderRadius: 12, gap: 8 }}>
                      {isEditing ? (
                        <View style={{ gap: 8 }}>
                          <TextInput
                            value={editingTitle}
                            onChangeText={setEditingTitle}
                            placeholder="عنوان مبحث"
                            placeholderTextColor={colors.mutedText}
                            style={{ backgroundColor: colors.surface, borderRadius: 8, padding: 8, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular', fontSize: 12 }}
                          />
                          <TextInput
                            value={editingDuration}
                            onChangeText={setEditingDuration}
                            placeholder="مدت به دقیقه"
                            keyboardType="number-pad"
                            placeholderTextColor={colors.mutedText}
                            style={{ backgroundColor: colors.surface, borderRadius: 8, padding: 8, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular', fontSize: 12 }}
                          />
                          <View style={{ flexDirection: 'row-reverse', gap: 6, justifyContent: 'flex-end' }}>
                            <Pressable onPress={() => void handleUpdateTask(p.task)} style={{ backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                              <RtlText style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>ذخیره</RtlText>
                            </Pressable>
                            <Pressable onPress={() => setEditingTaskNum(null)} style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}>
                              <RtlText style={{ color: colors.secondaryText, fontSize: 11, fontWeight: '800' }}>انصراف</RtlText>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <RtlText style={{ fontWeight: '800', fontSize: 12 }}>{p.course} • {p.title}</RtlText>
                            <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>مدت: {faNumber(p.duration)} دقیقه</RtlText>
                          </View>
                          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                            <Pressable onPress={() => handleStartEditTask(p as CustomPlanPart)} style={{ padding: 6 }}>
                              <Icon android="edit" ios="pencil" color={colors.primary} size={18} />
                            </Pressable>
                            <Pressable onPress={() => void handleDeleteTask(p.task)} style={{ padding: 6 }}>
                              <Icon android="delete" ios="trash" color={colors.red} size={18} />
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Add New Part Section */}
              <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                <RtlText style={{ fontWeight: '800', fontSize: 13 }}>افزودن پارت مطالعه جدید به این روز:</RtlText>
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                  {seedData.courses.map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => setNewTaskCourse(c.name)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 5,
                        borderRadius: 8,
                        backgroundColor: newTaskCourse === c.name ? colors.primary : colors.background,
                      }}>
                      <RtlText style={{ color: newTaskCourse === c.name ? '#FFFFFF' : colors.text, fontSize: 10, fontWeight: '800' }}>{c.shortName}</RtlText>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={newTaskTopic}
                  onChangeText={setNewTaskTopic}
                  placeholder="عنوان مبحث یا تست (مثلاً: تست سراسری بالینی ۹۸)"
                  placeholderTextColor={colors.mutedText}
                  style={{ backgroundColor: colors.background, borderRadius: 10, padding: 10, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
                />

                <TextInput
                  value={newTaskDuration}
                  onChangeText={setNewTaskDuration}
                  placeholder="مدت به دقیقه (مثلاً: ۶۰)"
                  keyboardType="number-pad"
                  placeholderTextColor={colors.mutedText}
                  style={{ backgroundColor: colors.background, borderRadius: 10, padding: 10, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
                />

                <PrimaryButton title="افزودن این پارت به روز" onPress={() => void handleAddTask()} />
              </View>

              {isDayCustomized ? (
                <Pressable onPress={() => void handleResetDay()} style={{ alignItems: 'center', paddingVertical: 6 }}>
                  <RtlText style={{ color: colors.red, fontSize: 11, fontWeight: '800' }}>بازنشانی این روز به برنامه اولیه ۱۱۴ روزه</RtlText>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Modal>
      ) : null}
    </Screen>
  );
}
