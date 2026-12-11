import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { ReviewLadder } from '@/components/plan-cards';
import { Card, Header, Icon, PrimaryButton, Rating, RtlText, Screen } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { faNumber, persianLongDate } from '@/lib/format';
import { courseColor } from '@/lib/plan';
import { buildReviewEvents, getUnit, nextStepFor, units } from '@/lib/reviews';

export default function ReviewLogScreen() {
  const params = useLocalSearchParams<{ unitId?: string; step?: string }>();
  const { state, saveReviewLog } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();
  const unit = getUnit(params.unitId) ?? units[0];
  const events = useMemo(() => buildReviewEvents(days, state.studyLogs, state.reviewLogs, today), [days, state.studyLogs, state.reviewLogs, today]);
  const requested = Number(params.step);
  const target = events.find((event) => event.unit.id === unit.id && event.step === requested) ?? nextStepFor(events, unit.id);
  const [quality, setQuality] = useState(4);
  const [correctPercent, setCorrectPercent] = useState('80');
  const [confidence, setConfidence] = useState(4);
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [note, setNote] = useState('');
  const accent = courseColor(unit.course, colors.primary);
  const firstDay = days.find((day) => day.id === unit.firstDayId);
  const lastDay = days.find((day) => day.id === unit.lastDayId);

  async function save() {
    if (!target) return;
    await saveReviewLog({
      unitId: unit.id,
      step: target.step,
      quality,
      correctPercent: Math.max(0, Math.min(100, Number(correctPercent) || 0)),
      confidence,
      difficulty,
      note,
    });
    Alert.alert('ثبت شد', `مرور «${target.label}» ذخیره شد.`, [{ text: 'باشه', onPress: () => router.back() }]);
  }

  return (
    <Screen>
      <Header title="ثبت مرور" subtitle={target ? `مرور ${target.label} • ${persianLongDate(target.dueIso)}` : 'همه مرورهای این مبحث انجام شده است'} />
      <Card style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 13 }}>
        <View style={{ width: 58, height: 58, borderRadius: 19, backgroundColor: `${accent}18`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon android="menu_book" ios="book.fill" color={accent} size={31} />
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <RtlText style={{ color: accent, fontWeight: '900' }}>{unit.course}</RtlText>
          <RtlText selectable style={{ fontWeight: '900', fontSize: 16, lineHeight: 24 }}>{unit.title}</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
            {firstDay && lastDay ? (firstDay.id === lastDay.id ? `روز ${faNumber(firstDay.id)} برنامه` : `روزهای ${faNumber(firstDay.id)} تا ${faNumber(lastDay.id)} برنامه`) : ''}
          </RtlText>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <RtlText style={{ fontWeight: '900' }}>نردبان مرور این مبحث</RtlText>
        <ReviewLadder events={events} unitId={unit.id} />
      </Card>

      {target ? (
        <>
          <Card style={{ gap: 18 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <RtlText style={{ fontWeight: '900' }}>کیفیت بازیابی</RtlText>
              <Rating value={quality} onChange={setQuality} />
            </View>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <RtlText style={{ fontWeight: '900' }}>درصد پاسخ درست</RtlText>
              <TextInput value={correctPercent} onChangeText={setCorrectPercent} keyboardType="number-pad" style={{ minWidth: 112, minHeight: 50, borderRadius: 17, backgroundColor: colors.background, color: colors.text, textAlign: 'center', fontWeight: '900', fontSize: 18, fontFamily: 'sans-serif' }} />
            </View>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <RtlText style={{ fontWeight: '900' }}>اعتماد به پاسخ</RtlText>
              <Rating value={confidence} onChange={setConfidence} kind="mood" />
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 13 }}>میزان سختی مفهومی مبحث:</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              سیستم فاصله مرور بعدی را بر اساس این سختی وزن‌دهی می‌کند (مباحث سخت زودتر تکرار می‌شوند).
            </RtlText>
            <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
              {[
                { key: 'easy', label: '🟢 ساده و مسلط', desc: 'فاصله بعدی بیشتر' },
                { key: 'normal', label: '🟡 استاندارد', desc: 'روند عادی' },
                { key: 'hard', label: '🔴 سخت و فرار', desc: 'تکرار زودتر' },
              ].map((item) => (
                <Pressable
                  key={item.key}
                  onPress={() => setDifficulty(item.key as any)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 14,
                    alignItems: 'center',
                    backgroundColor: difficulty === item.key ? colors.primarySoft : colors.background,
                    borderWidth: 1.5,
                    borderColor: difficulty === item.key ? colors.primary : colors.border,
                  }}>
                  <RtlText style={{ fontWeight: '900', fontSize: 11.5, color: difficulty === item.key ? colors.primary : colors.text }}>
                    {item.label}
                  </RtlText>
                  <RtlText style={{ fontSize: 9, color: colors.secondaryText }}>{item.desc}</RtlText>
                </Pressable>
              ))}
            </View>
          </Card>

          <Card>
            <RtlText style={{ color: colors.secondaryText, fontWeight: '800' }}>یادداشت مرور</RtlText>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="نقاط ضعف یا نکته‌های بازیابی را بنویسید"
              placeholderTextColor={colors.mutedText}
              multiline
              style={{ minHeight: 108, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'sans-serif', backgroundColor: colors.background }}
            />
          </Card>
          <PrimaryButton title={`ذخیره مرور ${target.label}`} onPress={() => void save()} icon={<Icon android="save" ios="checkmark.circle.fill" color="#FFFFFF" size={22} />} />
        </>
      ) : null}
    </Screen>
  );
}
