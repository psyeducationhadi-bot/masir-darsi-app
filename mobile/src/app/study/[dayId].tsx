import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, Rating, RtlText, Screen, SegmentedControl } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { addDays, faNumber, persianLongDate } from '@/lib/format';
import { courseColor, getPart, KIND_LABEL } from '@/lib/plan';
import { REVIEW_STEPS, unitAnchor, unitForPart } from '@/lib/reviews';
import type { StudyType } from '@/types/app';

const STUDY_TYPES: { key: StudyType; label: string; icon: string }[] = [
  { key: 'reading', label: 'درسنامه / متنی', icon: 'menu_book' },
  { key: 'testing', label: 'تست‌زنی', icon: 'checklist' },
  { key: 'summary', label: 'خلاصه‌نویسی', icon: 'edit_note' },
  { key: 'review', label: 'مرور سریع', icon: 'autorenew' },
  { key: 'analysis', label: 'تحلیل خطا', icon: 'psychology' },
];

export default function StudyLogScreen() {
  const params = useLocalSearchParams<{ dayId?: string; task?: string; duration?: string }>();
  const { state, saveStudyLog } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();
  const day = days.find((item) => item.id === Number(params.dayId)) ?? days[0];
  const [taskNumber, setTaskNumber] = useState(Math.max(1, Number(params.task) || 1));
  const part = getPart(day, taskNumber)!;
  const [studyType, setStudyType] = useState<StudyType>(
    part.kind === 'practice' ? 'testing' : part.kind === 'review' ? 'review' : 'reading',
  );
  const [minutes, setMinutes] = useState(params.duration ? String(Math.max(1, Number(params.duration) || part.duration)) : String(part.duration));
  const [pages, setPages] = useState('0');
  const [tests, setTests] = useState('0');
  const [reviews, setReviews] = useState('0');
  const [focus, setFocus] = useState(4);
  const [energy, setEnergy] = useState(4);
  const [mood, setMood] = useState(4);
  const [understanding, setUnderstanding] = useState(0);
  const [note, setNote] = useState('');
  const defaultStudied = day.isoDate < today ? day.isoDate : today;
  const [studiedIso, setStudiedIso] = useState(defaultStudied);
  const accent = useMemo(() => courseColor(part.course, colors.primary), [colors.primary, part.course]);
  const dateItems = useMemo(() => {
    const keys = new Map<string, string>();
    keys.set(today, 'امروز');
    keys.set(addDays(today, -1), 'دیروز');
    if (day.isoDate < today && !keys.has(day.isoDate)) keys.set(day.isoDate, 'روز برنامه');
    return [...keys.entries()].map(([key, label]) => ({ key, label }));
  }, [day.isoDate, today]);

  const liveEfficiency = Math.min(
    100,
    Math.round(
      (focus / 5) * 30 +
        (Math.max(1, understanding || 7) / 10) * 40 +
        (energy / 5) * 15 +
        (mood / 5) * 15,
    ),
  );

  function selectPart(task: number) {
    const next = getPart(day, task);
    setTaskNumber(task);
    if (next) {
      setMinutes(String(next.duration));
      if (next.kind === 'practice') setStudyType('testing');
      else if (next.kind === 'review') setStudyType('review');
      else setStudyType('reading');
    }
  }

  async function save() {
    if (understanding < 1 || understanding > 10) {
      Alert.alert('امتیاز فهم', 'لطفاً میزان فهم این پارت را از ۱ تا ۱۰ انتخاب کنید.');
      return;
    }
    const unit = part.kind === 'study' ? unitForPart(day.id, part.task) : undefined;
    const previousAnchor = unit ? unitAnchor(unit, days, state.studyLogs) : undefined;
    await saveStudyLog({
      dayId: day.id,
      task: part.task,
      course: part.course,
      durationMinutes: Math.max(0, Number(minutes) || 0),
      pages: Math.max(0, Number(pages) || 0),
      tests: Math.max(0, Number(tests) || 0),
      reviews: Math.max(0, Number(reviews) || 0),
      focus,
      energy,
      mood,
      understanding,
      note,
      studiedIso,
      studyType,
      efficiency: liveEfficiency,
    });
    let message = 'گزارش مطالعه ذخیره شد.';
    if (unit) {
      const anchor = previousAnchor?.studied && previousAnchor.iso > studiedIso ? previousAnchor.iso : studiedIso;
      const lines = REVIEW_STEPS.map((step) => `• ${step.label}: ${persianLongDate(addDays(anchor, step.offset))}`);
      message += `\n\nمرورهای «${unit.title}» در تقویم چیده شد:\n${lines.join('\n')}`;
    }
    Alert.alert('ثبت شد', message, [{ text: 'باشه', onPress: () => router.back() }]);
  }

  return (
    <Screen>
      <Header title="ثبت مطالعه" subtitle={`روز ${faNumber(day.id)} • ${day.dayName}، ${day.persianDate}`} />
      {day.parts.length > 1 ? (
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
          {day.parts.map((item) => {
            const active = item.task === taskNumber;
            const color = courseColor(item.course, colors.primary);
            return (
              <Pressable key={item.task} onPress={() => selectPart(item.task)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, backgroundColor: active ? color : colors.surface, borderWidth: 1, borderColor: active ? color : colors.border }}>
                <RtlText numberOfLines={1} style={{ color: active ? '#FFFFFF' : colors.secondaryText, fontWeight: '800', fontSize: 11 }}>{faNumber(item.task)}. {item.course}</RtlText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 13 }}>
        <View style={{ width: 58, height: 58, borderRadius: 19, backgroundColor: `${accent}18`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon android="menu_book" ios="book.fill" color={accent} size={31} />
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <RtlText style={{ color: accent, fontWeight: '900' }}>{part.course} • {KIND_LABEL[part.kind] ?? part.kind}</RtlText>
          <RtlText selectable style={{ fontWeight: '900', fontSize: 16, lineHeight: 24 }}>{part.title}</RtlText>
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <RtlText style={{ fontWeight: '800', color: colors.secondaryText }}>نوع دقیق جلسه مطالعه</RtlText>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
          {STUDY_TYPES.map((t) => {
            const selected = studyType === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setStudyType(t.key)}
                style={{
                  flexGrow: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: selected ? colors.primary : colors.background,
                  borderWidth: 1,
                  borderColor: selected ? colors.primary : colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <RtlText style={{ color: selected ? '#FFFFFF' : colors.text, fontWeight: '800', fontSize: 12 }}>
                  {t.label}
                </RtlText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <RtlText style={{ fontWeight: '800', color: colors.secondaryText }}>این مبحث را چه روزی خواندید؟</RtlText>
        <SegmentedControl value={studiedIso} onChange={setStudiedIso} items={dateItems} />
        <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>مرورهای ۱ روز، ۳ روز، ۲ هفته، ۱ ماه و ۳ ماه بعد از همین تاریخ چیده می‌شوند.</RtlText>
      </Card>

      <Card style={{ gap: 17 }}>
        <RtlText style={{ textAlign: 'center', color: colors.secondaryText, fontWeight: '800' }}>زمان مطالعه (دقیقه)</RtlText>
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => setMinutes(String(Math.max(0, (Number(minutes) || 0) - 15)))} style={{ width: 46, height: 46, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <RtlText style={{ color: colors.primary, fontSize: 24, fontWeight: '900' }}>−</RtlText>
          </Pressable>
          <NumberBox value={minutes} onChangeText={setMinutes} />
          <Pressable onPress={() => setMinutes(String((Number(minutes) || 0) + 15))} style={{ width: 46, height: 46, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <RtlText style={{ color: colors.primary, fontSize: 24, fontWeight: '900' }}>+</RtlText>
          </Pressable>
        </View>
        <LabeledInput label="تعداد صفحات خوانده‌شده (اختیاری)" value={pages} onChangeText={setPages} />
        <LabeledInput label="تعداد تست" value={tests} onChangeText={setTests} />
        <LabeledInput label="تعداد مرور" value={reviews} onChangeText={setReviews} />
      </Card>

      <Card style={{ gap: 18 }}>
        <ScoreRow label="تمرکز" value={focus} onChange={setFocus} kind="star" />
        <ScoreRow label="انرژی" value={energy} onChange={setEnergy} kind="energy" />
        <ScoreRow label="روحیه" value={mood} onChange={setMood} kind="mood" />
        <View style={{ height: 1, backgroundColor: colors.divider }} />
        <UnderstandingScore value={understanding} onChange={setUnderstanding} />
      </Card>

      {/* Pure Efficiency Live Indicator */}
      <Card style={{ backgroundColor: liveEfficiency >= 80 ? colors.tealSoft : colors.primarySoft, borderColor: liveEfficiency >= 80 ? colors.teal : colors.primary, flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 50, height: 50, borderRadius: 16, backgroundColor: liveEfficiency >= 80 ? colors.teal : colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <RtlText style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16 }}>{faNumber(liveEfficiency)}٪</RtlText>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <RtlText style={{ fontWeight: '900' }}>شاخص بازدهی خالص این پارت</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
            {liveEfficiency >= 85 ? 'بازدهی فوق‌العاده و یادگیری عمیق' : liveEfficiency >= 70 ? 'بازدهی مطلوب و تثبیت مناسب' : 'نیازمند مرور در ایستگاه‌های جبرانی'}
          </RtlText>
        </View>
      </Card>

      <Card>
        <RtlText style={{ color: colors.secondaryText, fontWeight: '800' }}>یادداشت</RtlText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="مثلاً: مطالعه خوب بود، مثال‌های این بخش مفید بودند"
          placeholderTextColor={colors.mutedText}
          multiline
          style={{ minHeight: 98, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'sans-serif', backgroundColor: colors.background }}
        />
      </Card>

      <PrimaryButton title="ذخیره" onPress={() => void save()} icon={<Icon android="save" ios="checkmark.circle.fill" color="#FFFFFF" size={22} />} />
    </Screen>
  );
}

function UnderstandingScore({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { colors } = useAppTheme();
  const selectedColor = value <= 0 ? colors.mutedText : value <= 5 ? colors.red : value <= 7 ? colors.yellow : colors.teal;
  const selectedSoft = value <= 0 ? colors.background : value <= 5 ? colors.redSoft : value <= 7 ? colors.yellowSoft : colors.tealSoft;
  const label = value <= 0 ? 'هنوز انتخاب نشده' : value <= 5 ? 'نیازمند مرور بیشتر' : value <= 7 ? 'در حال تثبیت' : 'فهم خوب و پایدار';

  return (
    <View style={{ gap: 13 }}>
      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <RtlText style={{ fontWeight: '900' }}>میزان فهم این پارت</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>از ۱ تا ۱۰ امتیاز بدهید؛ این امتیاز طیف یادگیری را می‌سازد.</RtlText>
        </View>
        <View style={{ minWidth: 58, height: 42, paddingHorizontal: 10, borderRadius: 14, backgroundColor: selectedSoft, alignItems: 'center', justifyContent: 'center' }}>
          <RtlText style={{ color: selectedColor, fontWeight: '900', fontSize: 17, fontVariant: ['tabular-nums'] }}>{value > 0 ? `${faNumber(value)}/۱۰` : '—'}</RtlText>
        </View>
      </View>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
        {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => {
          const scoreColor = score <= 5 ? colors.red : score <= 7 ? colors.yellow : colors.teal;
          const selected = score === value;
          return (
            <Pressable
              key={score}
              onPress={() => onChange(score)}
              style={({ pressed }) => ({
                width: '17.5%',
                flexGrow: 1,
                minHeight: 42,
                borderRadius: 13,
                borderWidth: 1,
                borderColor: selected ? scoreColor : colors.border,
                backgroundColor: selected ? scoreColor : colors.background,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.72 : 1,
              })}>
              <RtlText style={{ color: selected ? '#FFFFFF' : scoreColor, fontWeight: '900', fontSize: 14 }}>{faNumber(score)}</RtlText>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
        <RtlText style={{ color: colors.red, fontSize: 10, fontWeight: '800' }}>۱ تا ۵ قرمز</RtlText>
        <RtlText style={{ color: colors.yellow, fontSize: 10, fontWeight: '800' }}>۶ و ۷ زرد</RtlText>
        <RtlText style={{ color: colors.teal, fontSize: 10, fontWeight: '800' }}>۸ تا ۱۰ سبز</RtlText>
        <RtlText style={{ color: selectedColor, fontSize: 10, fontWeight: '900' }}>{label}</RtlText>
      </View>
    </View>
  );
}

function NumberBox({ value, onChangeText }: { value: string; onChangeText: (text: string) => void }) {
  const { colors } = useAppTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      keyboardType="number-pad"
      style={{ minWidth: 112, minHeight: 50, borderRadius: 17, backgroundColor: colors.background, color: colors.text, textAlign: 'center', fontSize: 18, fontWeight: '900', fontFamily: 'sans-serif', fontVariant: ['tabular-nums'] }}
    />
  );
}

function LabeledInput({ label, value, onChangeText }: { label: string; value: string; onChangeText: (text: string) => void }) {
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <RtlText style={{ flex: 1, fontWeight: '800' }}>{label}</RtlText>
      <NumberBox value={value} onChangeText={onChangeText} />
    </View>
  );
}

function ScoreRow({ label, value, onChange, kind }: { label: string; value: number; onChange: (value: number) => void; kind: 'star' | 'energy' | 'mood' }) {
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <RtlText style={{ fontWeight: '900', minWidth: 58 }}>{label}</RtlText>
      <Rating value={value} onChange={onChange} kind={kind} />
    </View>
  );
}
