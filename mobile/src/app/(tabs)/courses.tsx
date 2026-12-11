import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { Card, Header, Icon, ProgressRing, RtlText, Screen } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { courseDisplayName, getCourseProgress } from '@/lib/course-progress';
import { faNumber, formatMinutes } from '@/lib/format';

export default function CoursesScreen() {
  const { state } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();

  return (
    <Screen>
      <Header title="درس‌ها" subtitle="آمار مستقل هر درس فقط بر پایه گزارش‌های ثبت‌شده" />

      <Card style={{ backgroundColor: colors.primarySoft, borderColor: `${colors.primary}44` }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="library_books" ios="books.vertical.fill" color="#FFFFFF" size={27} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 16 }}>آمار مستقل هر درس</RtlText>
            <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>جلسه‌های گزارش‌شده، زمان واقعی و جاافتاده‌های هر درس جداگانه محاسبه می‌شوند.</RtlText>
          </View>
        </View>
      </Card>

      {seedData.courses.map((course) => {
        const progress = getCourseProgress(days, state.studyLogs, course.id, today);
        if (!progress) return null;
        const isMajor = state.majorCourseIds.includes(course.name);
        return (
          <Pressable
            key={course.id}
            onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
            style={({ pressed }) => ({ opacity: pressed ? 0.74 : 1 })}>
            <Card style={{ borderRightWidth: 5, borderRightColor: course.color, gap: 15 }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
                <ProgressRing value={progress.progress} size={78} color={course.color} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                    <RtlText style={{ color: course.color, fontWeight: '900', fontSize: 16 }}>{courseDisplayName(course.id)}</RtlText>
                    <View style={{ backgroundColor: isMajor ? colors.primarySoft : colors.background, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                      <RtlText style={{ color: isMajor ? colors.primary : colors.secondaryText, fontSize: 9, fontWeight: '800' }}>
                        {isMajor ? 'ماژور' : 'مینور'}
                      </RtlText>
                    </View>
                  </View>
                  <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11 }}>{course.name}</RtlText>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{faNumber(progress.reportedParts)} پارت دارای گزارش از {faNumber(progress.totalParts)} پارت</RtlText>
                </View>
                <Icon android="chevron_left" ios="chevron.left" color={course.color} size={21} />
              </View>
              <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                {[
                  { label: 'زمان برنامه', value: formatMinutes(progress.plannedMinutes), color: colors.primary },
                  { label: 'زمان واقعی', value: formatMinutes(progress.actualMinutes), color: colors.teal },
                  { label: 'جاافتاده', value: `${faNumber(progress.missed.length)} پارت`, color: colors.red },
                ].map((item) => (
                  <View key={item.label} style={{ flex: 1, minHeight: 66, borderRadius: 15, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 7 }}>
                    <RtlText numberOfLines={1} style={{ color: colors.secondaryText, fontSize: 9, textAlign: 'center' }}>{item.label}</RtlText>
                    <RtlText numberOfLines={1} style={{ color: item.color, fontSize: 11, fontWeight: '900', textAlign: 'center' }}>{item.value}</RtlText>
                  </View>
                ))}
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
