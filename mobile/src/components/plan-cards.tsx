import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { Card, Icon, RtlText } from '@/components/ui';
import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber, persianShortDate } from '@/lib/format';
import { courseColor, KIND_LABEL, type PlanPart } from '@/lib/plan';
import { REVIEW_STEPS, type ReviewEvent } from '@/lib/reviews';
import { findChaptersByCourseName, loadQuizCourse } from '@/lib/quiz-data';
import type { StudyLog } from '@/types/app';

export function PartCard({ dayId, part, logs, compact }: { dayId: number; part: PlanPart; logs: StudyLog[]; compact?: boolean }) {
  const { colors } = useAppTheme();
  const accent = courseColor(part.course, colors.primary);
  const partLogs = logs.filter((item) => item.dayId === dayId && item.task === part.task);
  const doneMinutes = partLogs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const percent = part.duration > 0 ? Math.min(1, doneMinutes / part.duration) : partLogs.length ? 1 : 0;
  const reported = partLogs.length > 0;
  const kindColor = part.kind === 'review' ? colors.blue : part.kind === 'practice' ? colors.orange : part.kind === 'catchup' ? colors.red : accent;

  return (
    <Pressable onPress={() => router.push({ pathname: '/study/[dayId]', params: { dayId: String(dayId), task: String(part.task) } })}>
      <Card style={{ borderRightWidth: 4, borderRightColor: accent, gap: 10 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: `${accent}18`, alignItems: 'center', justifyContent: 'center' }}>
            {reported ? <Icon android="check_circle" ios="checkmark.circle.fill" color={colors.teal} size={26} /> : <Icon android="menu_book" ios="book.fill" color={accent} size={25} />}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
              <RtlText numberOfLines={1} style={{ color: accent, fontSize: 12, fontWeight: '800', flexShrink: 1 }}>{part.course}</RtlText>
              <RtlText style={{ color: kindColor, backgroundColor: `${kindColor}18`, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, fontSize: 9, fontWeight: '900' }}>{KIND_LABEL[part.kind] ?? part.kind}</RtlText>
            </View>
            <RtlText selectable numberOfLines={compact ? 2 : 4} style={{ fontWeight: '800', lineHeight: 22 }}>{part.title}</RtlText>
          </View>
          {part.duration > 0 ? <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>{faNumber(part.duration)} دقیقه</RtlText> : null}
        </View>
        {part.duration > 0 ? (
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, height: 7, backgroundColor: colors.track, borderRadius: 10, overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${percent * 100}%`, backgroundColor: accent, borderRadius: 10 }} />
            </View>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{faNumber(Math.round(percent * 100))}٪</RtlText>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

export function reviewStatusMeta(event: ReviewEvent, colors: ReturnType<typeof useAppTheme>['colors']) {
  switch (event.status) {
    case 'overdue':
      return { label: `${faNumber(event.overdueDays)} روز تأخیر`, color: colors.red, soft: colors.redSoft };
    case 'due':
      return { label: 'امروز', color: colors.orange, soft: colors.orangeSoft };
    case 'done':
      return { label: 'انجام‌شده', color: colors.teal, soft: colors.tealSoft };
    case 'upcoming':
      return { label: 'در پیش‌رو', color: colors.primary, soft: colors.primarySoft };
    default:
      return { label: 'پیش‌بینی', color: colors.mutedText, soft: colors.background };
  }
}

export function ReviewRow({ event, showDate = true }: { event: ReviewEvent; showDate?: boolean }) {
  const { colors } = useAppTheme();
  const accent = courseColor(event.unit.course, colors.primary);
  const meta = reviewStatusMeta(event, colors);

  // یافتن نام فایل مرتبط برای بانک تست
  const quizFile = React.useMemo(() => {
    const mapping: Record<string, string> = {
      'روان‌شناسی بالینی': 'بالینی',
      'آسیب‌شناسی روانی': 'آسیب_و_کودک',
      'آسیب‌شناسی و روان‌شناسی کودک': 'آسیب_و_کودک',
      'روان‌شناسی رشد': 'رشد',
      'آمار و روش تحقیق': 'آمار_و_روش_تحقیق',
      'سنجش و اندازه‌گیری': 'سنجش',
      'علم النفس': 'علم النفس',
      'فیزیولوژی و انگیزش': 'فیزیولوژی_انگیزش',
    };
    return mapping[event.unit.course] ?? null;
  }, [event.unit.course]);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/review/[unitId]', params: { unitId: event.unit.id, step: String(event.step) } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>
      <Card style={{ borderRightWidth: 4, borderRightColor: accent, padding: 13, gap: 8, elevation: 0 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 11 }}>
          <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: `${accent}18`, alignItems: 'center', justifyContent: 'center' }}>
            <RtlText style={{ color: accent, fontWeight: '900', fontSize: 15 }}>{faNumber(event.step)}</RtlText>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <RtlText numberOfLines={2} style={{ fontWeight: '800', lineHeight: 21 }}>{event.unit.title}</RtlText>
            <RtlText numberOfLines={1} style={{ color: colors.secondaryText, fontSize: 11 }}>
              مرور {event.label} • {event.unit.course}{showDate ? ` • ${persianShortDate(event.dueIso)}` : ''}
            </RtlText>
          </View>
          <RtlText style={{ color: meta.color, backgroundColor: meta.soft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9, fontSize: 10, fontWeight: '900' }}>{meta.label}</RtlText>
        </View>
        {/* دکمه تست فصل مرتبط */}
        {quizFile ? (
          <Pressable
            onPress={() => router.push({ pathname: '/(tabs)/quiz', params: { courseFile: quizFile } })}
            style={({ pressed }) => ({
              flexDirection: 'row-reverse',
              alignItems: 'center',
              gap: 6,
              backgroundColor: pressed ? `${colors.primary}22` : `${colors.primary}12`,
              paddingHorizontal: 10,
              paddingVertical: 7,
              borderRadius: 10,
              alignSelf: 'flex-start',
            })}
          >
            <Icon android="quiz" ios="doc.text.fill" color={colors.primary} size={15} />
            <RtlText style={{ color: colors.primary, fontSize: 11, fontWeight: '900' }}>🎯 تست این درس را بزن</RtlText>
          </Pressable>
        ) : null}
      </Card>
    </Pressable>
  );
}

export function ReviewLadder({ events, unitId }: { events: ReviewEvent[]; unitId: string }) {
  const { colors } = useAppTheme();
  const list = REVIEW_STEPS.map((step) => events.find((event) => event.unit.id === unitId && event.step === step.step)).filter((item): item is ReviewEvent => Boolean(item));
  return (
    <View style={{ gap: 8 }}>
      {list.map((event) => {
        const meta = reviewStatusMeta(event, colors);
        return (
          <View key={event.key} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: meta.soft, alignItems: 'center', justifyContent: 'center' }}>
              <RtlText style={{ color: meta.color, fontWeight: '900', fontSize: 11 }}>{faNumber(event.step)}</RtlText>
            </View>
            <RtlText style={{ flex: 1, fontWeight: '700', fontSize: 12 }}>{event.label}</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>{persianShortDate(event.dueIso)}</RtlText>
            <RtlText style={{ color: meta.color, fontSize: 10, fontWeight: '900', minWidth: 62, textAlign: 'left' }}>{meta.label}</RtlText>
          </View>
        );
      })}
    </View>
  );
}
