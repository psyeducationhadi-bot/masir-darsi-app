import React, { useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { ReviewRow } from '@/components/plan-cards';
import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SegmentedControl } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { calculateCrisisStats, generateCrisisSmoothingPlan } from '@/lib/crisis-management';
import { faNumber, formatMinutes } from '@/lib/format';
import { buildReviewEvents, isActionable, REVIEW_STEPS, units, calculateUnitMemoryHealth } from '@/lib/reviews';

export default function ReviewsScreen() {
  const { state, applyCrisisOffsets, clearCrisisOffsets } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();
  const [filter, setFilter] = useState('due');
  const [query, setQuery] = useState('');
  const [onlyMajors, setOnlyMajors] = useState(false);

  const events = useMemo(
    () => buildReviewEvents(days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets),
    [days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets],
  );

  // Calculate memory health summary using Ebbinghaus indicator
  const memoryHealthSummary = useMemo(() => {
    const reports = units.map((unit) => calculateUnitMemoryHealth(unit.id, events, today));
    const counts = { optimal: 0, moderate: 0, critical: 0, unstudied: 0 };
    let totalPercent = 0;
    reports.forEach((r) => {
      counts[r.status as keyof typeof counts]++;
      totalPercent += r.healthPercent;
    });
    const avgPercent = reports.length ? Math.round(totalPercent / reports.length) : 0;
    return { ...counts, avgPercent };
  }, [events, today]);

  const crisisStats = useMemo(
    () => calculateCrisisStats(events, state.majorCourseIds),
    [events, state.majorCourseIds],
  );

  const counts = useMemo(
    () => ({
      due: events.filter(isActionable).length,
      upcoming: events.filter((event) => event.status === 'upcoming').length,
      done: events.filter((event) => event.status === 'done').length,
      projected: events.filter((event) => event.status === 'projected').length,
    }),
    [events],
  );

  const filtered = useMemo(() => {
    const normalized = query.trim();
    const list = events.filter((event) => {
      const matches =
        filter === 'due'
          ? isActionable(event)
          : filter === 'upcoming'
            ? event.status === 'upcoming'
            : filter === 'done'
              ? event.status === 'done'
              : event.status === 'projected';
      const matchesMajor = !onlyMajors || state.majorCourseIds.includes(event.unit.course);
      return (
        matches &&
        matchesMajor &&
        (!normalized || `${event.unit.course} ${event.unit.title}`.includes(normalized))
      );
    });
    return list.sort((a, b) =>
      filter === 'done'
        ? (b.log?.reviewedAt ?? '').localeCompare(a.log?.reviewedAt ?? '')
        : a.dueIso.localeCompare(b.dueIso) || a.step - b.step,
    );
  }, [events, filter, query, onlyMajors, state.majorCourseIds]);

  const hasActiveOffsets = Object.keys(state.reviewCrisisOffsets || {}).length > 0;

  function handleSmoothBacklog() {
    const offsets = generateCrisisSmoothingPlan(events, today, 5, true, state.majorCourseIds);
    void applyCrisisOffsets(offsets);
    Alert.alert(
      'توزیع هوشمند بحران فعال شد',
      'مرورهای عقب‌افتاده با اولویت دروس ماژور (بالینی، آسیب، رشد) در ۵ روز کاری آینده پخش شدند تا از حجم سنگین یک‌روزه جلوگیری شود.',
    );
  }

  function handleResetSmoothing() {
    void clearCrisisOffsets();
    Alert.alert('بازنشانی شد', 'تاریخ تمام مرورها به وضعیت پایه تقویم برگشت.');
  }

  return (
    <Screen>
      <Header
        title="مرورهای فاصله‌دار"
        subtitle={`${faNumber(units.length)} مبحث • ${REVIEW_STEPS.map((step) => step.label.replace(' بعد', '')).join('، ')}`}
      />

      {/* Review Crisis Management Banner */}
      <Card
        style={{
          backgroundColor:
            crisisStats.severity === 'crisis'
              ? colors.redSoft
              : crisisStats.severity === 'warning'
                ? colors.orangeSoft
                : colors.tealSoft,
          borderColor:
            crisisStats.severity === 'crisis'
              ? colors.red
              : crisisStats.severity === 'warning'
                ? colors.orange
                : colors.teal,
          gap: 12,
        }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, flex: 1 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon
                android={crisisStats.severity === 'normal' ? 'verified' : 'crisis_alert'}
                ios={crisisStats.severity === 'normal' ? 'checkmark.seal.fill' : 'exclamationmark.triangle.fill'}
                color={
                  crisisStats.severity === 'crisis'
                    ? colors.red
                    : crisisStats.severity === 'warning'
                      ? colors.orange
                      : colors.teal
                }
                size={26}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <RtlText style={{ fontWeight: '900', fontSize: 15 }}>
                {crisisStats.severity === 'crisis'
                  ? 'بحران انباشت مرورها (مدیریت هوشمند)'
                  : crisisStats.severity === 'warning'
                    ? 'هشدار افزایش مرورهای معوق'
                    : 'وضعیت مرورها: متعادل و منظم'}
              </RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                {faNumber(crisisStats.overdueCount)} مرور معوق ({formatMinutes(crisisStats.totalEstimatedMinutes)}) • {faNumber(crisisStats.majorOverdueCount)} مبحث ماژور
              </RtlText>
            </View>
          </View>
        </View>

        <RtlText style={{ color: colors.text, fontSize: 12, lineHeight: 21 }}>
          {crisisStats.suggestedAction}
        </RtlText>
        {/* Memory Health Summary Card */}
        <Card style={{ marginTop: 12, backgroundColor: colors.surface, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', padding: 12 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 14, color: colors.text }}>شاخص زنده حافظه (Ebbinghaus)</RtlText>
            <RtlText style={{ fontSize: 14, color: colors.secondaryText }}>{memoryHealthSummary.avgPercent}% متوسط</RtlText>
          </View>
          <View style={{ flexDirection: 'row-reverse', gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
            <RtlText style={{ color: colors.green, fontSize: 13 }}>بهینه: {memoryHealthSummary.optimal}</RtlText>
            <RtlText style={{ color: colors.yellow, fontSize: 13 }}>متوسط: {memoryHealthSummary.moderate}</RtlText>
            <RtlText style={{ color: colors.red, fontSize: 13 }}>بحران: {memoryHealthSummary.critical}</RtlText>
            <RtlText style={{ color: colors.gray, fontSize: 13 }}>نیاز به مطالعه: {memoryHealthSummary.unstudied}</RtlText>
          </View>
        </Card>

        {crisisStats.overdueCount > 0 ? (
          <View style={{ flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' }}>
            <Pressable
              onPress={handleSmoothBacklog}
              style={{
                backgroundColor: colors.primary,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                flexDirection: 'row-reverse',
                alignItems: 'center',
                gap: 6,
              }}>
              <Icon android="auto_fix_high" ios="wand.and.stars" color="#FFFFFF" size={16} />
              <RtlText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 11 }}>توزیع هوشمند بحران (پخش در ۵ روز)</RtlText>
            </Pressable>

            <Pressable
              onPress={() => setOnlyMajors((v) => !v)}
              style={{
                backgroundColor: onlyMajors ? colors.teal : colors.surface,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
              <RtlText style={{ color: onlyMajors ? '#FFFFFF' : colors.text, fontWeight: '800', fontSize: 11 }}>
                {onlyMajors ? 'نمایش همه مرورها' : 'فقط دروس ماژور (اضطراری)'}
              </RtlText>
            </Pressable>

            {hasActiveOffsets ? (
              <Pressable
                onPress={handleResetSmoothing}
                style={{
                  backgroundColor: colors.surface,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}>
                <RtlText style={{ color: colors.secondaryText, fontWeight: '800', fontSize: 11 }}>لغو پخش هوشمند</RtlText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Card>

      <SegmentedControl
        value={filter}
        onChange={setFilter}
        items={[
          { key: 'due', label: `سررسید (${faNumber(counts.due)})` },
          { key: 'upcoming', label: `پیش‌رو (${faNumber(counts.upcoming)})` },
          { key: 'done', label: `انجام (${faNumber(counts.done)})` },
          { key: 'projected', label: `پیش‌بینی` },
        ]}
      />

      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 16,
          paddingHorizontal: 14,
          flexDirection: 'row-reverse',
          alignItems: 'center',
          gap: 9,
        }}>
        <Icon android="search" ios="magnifyingglass" color={colors.mutedText} size={21} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="جست‌وجوی درس یا مبحث"
          placeholderTextColor={colors.mutedText}
          style={{ flex: 1, minHeight: 50, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
        />
      </View>

      {filtered.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
          <Icon android="task_alt" ios="checkmark.seal.fill" color={colors.teal} size={42} />
          <RtlText style={{ fontWeight: '900', fontSize: 17 }}>موردی در این بخش نیست</RtlText>
          <RtlText style={{ color: colors.secondaryText, textAlign: 'center' }}>
            بعد از ثبت مطالعه‌ی هر مبحث، مرورهایش اینجا ظاهر می‌شوند.
          </RtlText>
        </Card>
      ) : null}

      {filtered.slice(0, 60).map((event) => (
        <ReviewRow key={event.key} event={event} />
      ))}
      {filtered.length > 60 ? (
        <RtlText style={{ color: colors.secondaryText, textAlign: 'center' }}>
          برای دیدن بقیه، جست‌وجو را محدودتر کنید.
        </RtlText>
      ) : null}
    </Screen>
  );
}
