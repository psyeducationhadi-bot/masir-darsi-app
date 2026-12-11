import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { Card, Header, Icon, ProgressRing, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { courseDisplayName, getCourseProgress } from '@/lib/course-progress';
import { faNumber, formatMinutes } from '@/lib/format';
import { calculatePaceMatrix } from '@/lib/pace-matrix';

export default function CourseDetailsScreen() {
  const params = useLocalSearchParams<{ courseId?: string }>();
  const { state } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();
  const courseId = params.courseId ?? 'psychopathology';
  const progress = getCourseProgress(days, state.studyLogs, courseId, today);

  if (!progress) {
    return (
      <Screen>
        <Header title="درس پیدا نشد" subtitle="شناسه این درس در برنامه وجود ندارد." />
      </Screen>
    );
  }

  const { course } = progress;
  const paceSummary = calculatePaceMatrix(state.studyLogs);
  const subjectPace = paceSummary.subjects.find((s) => s.courseName === course.name);
  return (
    <Screen>
      <Header title={courseDisplayName(course.id)} subtitle={course.name} />

      <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', borderRightWidth: 5, borderRightColor: course.color }}>
        <ProgressRing value={progress.progress} size={94} color={course.color} />
        <View style={{ flex: 1, gap: 6 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>پیشرفت واقعی جلسه‌ها</RtlText>
          <RtlText style={{ fontSize: 20, fontWeight: '900' }}>{faNumber(progress.reportedParts)} از {faNumber(progress.totalParts)} جلسه</RtlText>
          <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>تنها جلسه‌هایی خوانده‌شده محسوب می‌شوند که برای آن‌ها گزارش ثبت کرده‌اید.</RtlText>
        </View>
      </Card>

      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 }}>
        {[
          { label: 'کل جلسه‌ها', value: progress.totalParts, suffix: 'جلسه', color: course.color, icon: ['auto_stories', 'books.vertical.fill'] as const },
          { label: 'گزارش‌شده', value: progress.reportedParts, suffix: 'جلسه', color: colors.teal, icon: ['task_alt', 'checkmark.circle.fill'] as const },
          { label: 'زمان واقعی', value: Math.round(progress.actualMinutes / 60), suffix: `ساعت از ${faNumber(Math.round(progress.plannedMinutes / 60))}`, color: colors.orange, icon: ['hourglass_bottom', 'hourglass.bottomhalf.filled'] as const },
          { label: 'تست‌ها', value: progress.tests, suffix: 'تست ثبت‌شده', color: colors.blue, icon: ['quiz', 'checkmark.square.fill'] as const },
          { label: 'جاافتاده‌های این درس', value: progress.missed.length, suffix: 'پارت', color: colors.red, icon: ['event_busy', 'calendar.badge.exclamationmark'] as const },
        ].map((item) => (
          <Card key={item.label} style={{ width: '47%', flexGrow: 1, minHeight: 132, elevation: 0, justifyContent: 'center' }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: `${item.color}18`, alignItems: 'center', justifyContent: 'center' }}>
              <Icon android={item.icon[0]} ios={item.icon[1]} color={item.color} size={21} />
            </View>
            <RtlText style={{ color: item.color, fontSize: 12, fontWeight: '800' }}>{item.label}</RtlText>
            <RtlText style={{ fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{faNumber(item.value)} {item.suffix}</RtlText>
          </Card>
        ))}
      </View>

      {subjectPace ? (
        <Card style={{ gap: 8 }}>
          <SectionTitle title="ماتریس سرعت در این درس" />
          <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ gap: 2 }}>
              <RtlText style={{ fontWeight: '800', fontSize: 13 }}>
                سرعت متن: {faNumber(subjectPace.readingPacePerHour)} ص/ساعت • تست: {faNumber(subjectPace.testPacePerHour)} تست/ساعت
              </RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                استاندارد کنکور: {faNumber(subjectPace.benchmarkPagesPerHour.min)} تا {faNumber(subjectPace.benchmarkPagesPerHour.max)} ص/ساعت
              </RtlText>
            </View>
            <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
              <RtlText style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>{subjectPace.statusText}</RtlText>
            </View>
          </View>
        </Card>
      ) : null}

      <SectionTitle
        title="جاافتاده‌های همین درس"
        action={<RtlText style={{ color: progress.missed.length ? colors.red : colors.teal, fontSize: 12, fontWeight: '900' }}>{faNumber(progress.missed.length)} پارت</RtlText>}
      />

      {progress.missed.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 10, backgroundColor: colors.tealSoft }}>
          <Icon android="done_all" ios="checkmark.seal.fill" color={colors.teal} size={36} />
          <RtlText style={{ color: colors.teal, fontWeight: '900', textAlign: 'center' }}>در این درس پارت جاافتاده‌ای ندارید</RtlText>
        </Card>
      ) : (
        progress.missed.map((item) => (
          <Pressable
            key={`${item.dayId}:${item.task}`}
            onPress={() => router.push({ pathname: '/study/[dayId]', params: { dayId: String(item.dayId), task: String(item.task) } })}
            style={({ pressed }) => ({ opacity: pressed ? 0.74 : 1 })}>
            <Card style={{ borderRightWidth: 4, borderRightColor: colors.red, gap: 9, elevation: 0 }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <RtlText style={{ color: colors.red, fontWeight: '900' }}>{faNumber(item.task)}</RtlText>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <RtlText selectable style={{ fontWeight: '900' }}>روز {faNumber(item.dayNumber)} • پارت {faNumber(item.task)}</RtlText>
                  <RtlText selectable style={{ color: colors.secondaryText, fontSize: 10 }}>{item.dayName}، {item.persianDate}</RtlText>
                </View>
                <Icon android="edit_note" ios="square.and.pencil" color={colors.red} size={21} />
              </View>
              <RtlText selectable numberOfLines={2} style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>{item.part.title}</RtlText>
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
