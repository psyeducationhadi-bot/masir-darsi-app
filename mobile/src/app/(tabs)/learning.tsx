import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Header, Icon, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { courseDisplayName, getCourse, getLearningParts, type LearningBand } from '@/lib/course-progress';
import { faNumber } from '@/lib/format';

const BAND_META: Record<LearningBand, { title: string; range: string; description: string }> = {
  red: { title: 'نیازمند یادگیری دوباره', range: 'امتیاز ۱ تا ۵', description: 'ابتدا این پارت‌ها را مرور عمیق کنید.' },
  yellow: { title: 'در حال تثبیت', range: 'امتیاز ۶ و ۷', description: 'با بازیابی و تست کوتاه تثبیت می‌شوند.' },
  green: { title: 'فهم پایدار', range: 'امتیاز ۸ تا ۱۰', description: 'برای مرور فاصله‌دار معمول آماده‌اند.' },
  unrated: { title: 'بدون امتیاز فهم', range: 'گزارش نسخه‌های قبل', description: 'برای تعیین رنگ، گزارش این پارت را دوباره ثبت کنید.' },
};

export default function LearningSpectrumScreen() {
  const { state } = useAppState();
  const { colors } = useAppTheme();
  const { days } = usePlan();
  const [courseId, setCourseId] = useState<string>('clinical');
  const course = getCourse(courseId) ?? seedData.courses[0];
  const parts = useMemo(() => getLearningParts(days, state.studyLogs, courseId), [courseId, days, state.studyLogs]);
  const bandColors: Record<LearningBand, { color: string; soft: string }> = {
    red: { color: colors.red, soft: colors.redSoft },
    yellow: { color: colors.yellow, soft: colors.yellowSoft },
    green: { color: colors.teal, soft: colors.tealSoft },
    unrated: { color: colors.mutedText, soft: colors.background },
  };

  return (
    <Screen>
      <Header title="طیف یادگیری" subtitle="نقشه فهم پارت‌ها بر پایه امتیازهایی که خودتان ثبت می‌کنید" />

      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
        {seedData.courses.map((item) => (
          <Pressable key={item.id} onPress={() => setCourseId(item.id)} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: courseId === item.id ? item.color : colors.surface, borderWidth: 1, borderColor: courseId === item.id ? item.color : colors.border }}>
            <RtlText style={{ color: courseId === item.id ? '#FFFFFF' : colors.secondaryText, fontWeight: '800', fontSize: 11 }}>{item.shortName}</RtlText>
          </Pressable>
        ))}
      </View>

      <Card style={{ borderRightWidth: 4, borderRightColor: course.color, backgroundColor: `${course.color}12` }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: `${course.color}20`, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="psychology" ios="brain.head.profile" color={course.color} size={28} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 17 }}>{courseDisplayName(course.id)}</RtlText>
            <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11 }}>{course.name}</RtlText>
          </View>
          <View style={{ minWidth: 44, height: 38, paddingHorizontal: 9, borderRadius: 13, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <RtlText style={{ color: course.color, fontWeight: '900' }}>{faNumber(parts.length)}</RtlText>
          </View>
        </View>
      </Card>

      {parts.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32, gap: 12 }}>
          <View style={{ width: 70, height: 70, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="insights" ios="chart.bar.fill" color={colors.primary} size={37} />
          </View>
          <RtlText style={{ fontWeight: '900', fontSize: 17, textAlign: 'center' }}>هنوز طیفی برای این درس ساخته نشده است</RtlText>
          <RtlText selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21, textAlign: 'center' }}>پس از ثبت گزارش مطالعه و انتخاب امتیاز فهم، پارت‌ها در گروه قرمز، زرد یا سبز قرار می‌گیرند.</RtlText>
        </Card>
      ) : null}

      {(['red', 'yellow', 'green', 'unrated'] as const).map((band) => {
        const bandParts = parts.filter((item) => item.band === band);
        if (bandParts.length === 0) return null;
        const meta = BAND_META[band];
        const tone = bandColors[band];
        return (
          <React.Fragment key={band}>
            <SectionTitle
              title={meta.title}
              action={<RtlText style={{ color: tone.color, fontSize: 11, fontWeight: '900' }}>{meta.range} • {faNumber(bandParts.length)} پارت</RtlText>}
            />
            <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11 }}>{meta.description}</RtlText>
            {bandParts.map((item) => (
              <Pressable
                key={item.key}
                onPress={() => router.push({ pathname: '/study/[dayId]', params: { dayId: String(item.dayId), task: String(item.task) } })}
                style={({ pressed }) => ({ opacity: pressed ? 0.74 : 1 })}>
                <Card style={{ borderRightWidth: 5, borderRightColor: tone.color, backgroundColor: tone.soft, gap: 10, elevation: 0 }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 11 }}>
                    <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                      <RtlText style={{ color: tone.color, fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{item.log.understanding > 0 ? faNumber(item.log.understanding) : '—'}</RtlText>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <RtlText selectable style={{ fontWeight: '900', fontSize: 14 }}>روز {faNumber(item.dayId)} • پارت {faNumber(item.task)}</RtlText>
                      <RtlText selectable numberOfLines={2} style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>{item.part.title}</RtlText>
                    </View>
                    <Icon android="chevron_left" ios="chevron.left" color={tone.color} size={19} />
                  </View>
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 7 }}>
                    {[`${item.dayName}، ${item.persianDate}`, `${faNumber(item.part.duration)} دقیقه`].map((label) => (
                      <RtlText key={label} style={{ color: colors.secondaryText, backgroundColor: colors.surface, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, fontSize: 10 }}>{label}</RtlText>
                    ))}
                  </View>
                </Card>
              </Pressable>
            ))}
          </React.Fragment>
        );
      })}
    </Screen>
  );
}
