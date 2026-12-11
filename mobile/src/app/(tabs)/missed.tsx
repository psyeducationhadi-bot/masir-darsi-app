import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { faNumber, formatMinutes } from '@/lib/format';
import {
  buildSmartCatchupDistribution,
  getMissedParts,
  type MissedPart,
  type SmartCatchupDistributionResult,
} from '@/lib/missed';
import { buildReviewEvents } from '@/lib/reviews';
import { courseColor, KIND_LABEL } from '@/lib/plan';
import { generateCatchupPlanPdf } from '@/lib/pdf-reports';

export default function MissedPartsScreen() {
  const { state, saveBatchCustomDayParts } = useAppState();
  const { colors } = useAppTheme();
  const [filter, setFilter] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [distributeModalVisible, setDistributeModalVisible] = useState(false);
  const [stagedDistribution, setStagedDistribution] = useState<SmartCatchupDistributionResult | null>(null);

  const { days, today } = usePlan();
  const missedParts = useMemo(
    () => getMissedParts(days, state.studyLogs, today, state.dayDutyMode),
    [days, state.studyLogs, today, state.dayDutyMode],
  );

  const reviewEvents = useMemo(
    () => buildReviewEvents(days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets),
    [days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets],
  );
  const overdueReviews = useMemo(
    () =>
      reviewEvents
        .filter((e) => e.status === 'overdue')
        .map((e) => ({
          unitTitle: e.unit.title,
          course: e.unit.course,
          step: e.step,
          label: e.label,
          dueIso: e.dueIso,
          overdueDays: e.overdueDays,
        })),
    [reviewEvents],
  );

  const visibleParts = filter === 'all'
    ? missedParts
    : missedParts.filter((item) => item.part.course === filter);
  const totalMinutes = missedParts.reduce((sum, item) => sum + item.part.duration, 0);

  function handlePrepareSmartDistribution() {
    if (missedParts.length === 0) {
      Alert.alert('تبریک', 'هیچ پارت جامانده‌ای برای پخش کردن وجود ندارد.');
      return;
    }

    const result = buildSmartCatchupDistribution(
      missedParts,
      days,
      today,
      state.customPlanParts,
      21,
    );

    if (result.distribution.length === 0) {
      Alert.alert('توجه', 'روز مناسبی در تقویم آینده برای پخش پارت‌ها پیدا نشد.');
      return;
    }

    setStagedDistribution(result);
    setDistributeModalVisible(true);
  }

  async function handleConfirmSmartDistribution() {
    if (!stagedDistribution) return;

    try {
      await saveBatchCustomDayParts(stagedDistribution.batchUpdates);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDistributeModalVisible(false);
      Alert.alert(
        'پخش هوشمند انجام شد 🎉',
        `تعداد ${faNumber(stagedDistribution.distribution.length)} مبحث جامانده با موفقیت در روزهای آینده و ایستگاه‌های جبرانی برنامه چیده شدند.`,
        [
          { text: 'مشاهده تقویم برنامه', onPress: () => router.push('/(tabs)/plan') },
          { text: 'بسیار عالی', style: 'default' },
        ],
      );
    } catch {
      Alert.alert('خطا', 'مشکلی در اعمال تغییرات برنامه رخ داد.');
    }
  }

  async function handleExportPdf() {
    setExporting(true);
    try {
      const res = await generateCatchupPlanPdf({
        settings: state.settings,
        missedParts,
        overdueReviews,
        overdueReviewCount: overdueReviews.length,
      });
      if (res) {
        // Alert already handled in pdf helper
      }
    } catch {
      // ignore
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <Header title="جاافتاده‌ها" subtitle="مدیریت و پخش هوشمند پارت‌های گذشته بدون فشار و استرس" />

      {/* Overview Status Card */}
      <Card style={{ backgroundColor: missedParts.length > 0 ? colors.redSoft : colors.tealSoft, borderColor: missedParts.length > 0 ? colors.red : colors.teal, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: missedParts.length > 0 ? colors.red : colors.teal, opacity: 0.08, left: -45, top: -55 }} />
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 13 }}>
          <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android={missedParts.length > 0 ? 'event_busy' : 'task_alt'} ios={missedParts.length > 0 ? 'calendar.badge.exclamationmark' : 'checkmark.seal.fill'} color={missedParts.length > 0 ? colors.red : colors.teal} size={29} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 17 }}>{missedParts.length > 0 ? `${faNumber(missedParts.length)} پارت جاافتاده` : 'هیچ پارت جاافتاده‌ای ندارید'}</RtlText>
            <RtlText selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 20 }}>
              {missedParts.length > 0 ? `${formatMinutes(totalMinutes)} مطالعه معوقه. می‌توانید با دکمه زیر آن‌ها را به صورت متوازن در روزهای آینده پخش کنید.` : 'برای همه پارت‌های روزهای گذشته گزارش ثبت شده است.'}
            </RtlText>
          </View>
        </View>
      </Card>

      {/* Smart Distribute & PDF Actions */}
      {missedParts.length > 0 ? (
        <View style={{ gap: 8 }}>
          <PrimaryButton
            title="✨ پخش هوشمند مباحث جامانده در روزهای آینده"
            icon={<Icon android="auto_mode" ios="sparkles" color="#FFFFFF" size={20} />}
            onPress={handlePrepareSmartDistribution}
          />
          <PrimaryButton
            secondary
            title={exporting ? 'در حال تولید PDF...' : 'استخراج PDF برنامه جبرانی برای مشاور'}
            icon={<Icon android="picture_as_pdf" ios="doc.text" color={colors.primary} size={20} />}
            onPress={() => void handleExportPdf()}
          />
        </View>
      ) : null}

      {/* Filter by course chips */}
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
        {[{ key: 'all', label: `همه (${faNumber(missedParts.length)})` }, ...seedData.courses
          .map((course) => ({ key: course.name, label: `${course.shortName} (${faNumber(missedParts.filter((item) => item.part.course === course.name).length)})`, count: missedParts.filter((item) => item.part.course === course.name).length }))
          .filter((item) => item.count > 0)].map((item) => (
          <Pressable key={item.key} onPress={() => setFilter(item.key)} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: filter === item.key ? colors.primary : colors.surface, borderWidth: 1, borderColor: filter === item.key ? colors.primary : colors.border }}>
            <RtlText style={{ color: filter === item.key ? '#FFFFFF' : colors.secondaryText, fontWeight: '800', fontSize: 11 }}>{item.label}</RtlText>
          </Pressable>
        ))}
      </View>

      {/* List of Missed Parts */}
      {visibleParts.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 34, gap: 12 }}>
          <View style={{ width: 70, height: 70, borderRadius: 24, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="done_all" ios="checkmark.circle.fill" color={colors.teal} size={38} />
          </View>
          <RtlText style={{ fontSize: 17, fontWeight: '900', textAlign: 'center' }}>این فهرست خالی است</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 21, textAlign: 'center' }}>پارت‌های امروز تا پایان روز جاافتاده محسوب نمی‌شوند و پارت‌های آینده نیز در این بخش نمایش داده نخواهند شد.</RtlText>
        </Card>
      ) : (
        visibleParts.map((item) => {
          const accent = courseColor(item.part.course, colors.primary);
          return (
            <Card key={`${item.dayId}-${item.task}`} style={{ borderRightWidth: 4, borderRightColor: accent, gap: 15 }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ width: 50, height: 50, borderRadius: 17, backgroundColor: `${accent}18`, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon android="menu_book" ios="book.fill" color={accent} size={27} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <RtlText style={{ color: accent, fontWeight: '900', fontSize: 13 }}>{item.part.course}</RtlText>
                  <RtlText selectable style={{ fontWeight: '900', fontSize: 16 }}>روز {faNumber(item.dayNumber)} • پارت {faNumber(item.task)}</RtlText>
                  <RtlText selectable style={{ color: colors.secondaryText, fontSize: 11 }}>{item.dayName}، {item.persianDate} • هفته {faNumber(item.week)}</RtlText>
                </View>
                <View style={{ backgroundColor: colors.redSoft, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10 }}>
                  <RtlText style={{ color: colors.red, fontWeight: '900', fontSize: 10 }}>{faNumber(item.overdueDays)} روز قبل</RtlText>
                </View>
              </View>

              <RtlText selectable style={{ color: colors.secondaryText, lineHeight: 23, fontSize: 12 }}>{item.part.title}</RtlText>

              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { label: `${faNumber(item.part.duration)} دقیقه`, android: 'schedule' as const, ios: 'clock.fill' as const },
                  { label: KIND_LABEL[item.part.kind] ?? item.part.kind, android: 'tag' as const, ios: 'number' as const },
                ].map((detail) => (
                  <View key={detail.label} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: colors.background, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 7 }}>
                    <Icon android={detail.android} ios={detail.ios} color={accent} size={15} />
                    <RtlText selectable style={{ color: colors.secondaryText, fontSize: 10, fontWeight: '800' }}>{detail.label}</RtlText>
                  </View>
                ))}
              </View>

              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <PrimaryButton
                title="ثبت گزارش این پارت"
                icon={<Icon android="edit_note" ios="square.and.pencil" color="#FFFFFF" size={22} />}
                onPress={() => router.push({ pathname: '/study/[dayId]', params: { dayId: String(item.dayId), task: String(item.task) } })}
              />
              <Pressable
                onPress={() => router.push({ pathname: '/focus', params: { dayId: String(item.dayId), task: String(item.task) } })}
                style={({ pressed }) => ({ minHeight: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.72 : 1 })}>
                <Icon android="center_focus_strong" ios="scope" color={colors.primary} size={20} />
                <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 13 }}>شروع تمرکز روی این پارت</RtlText>
              </Pressable>
            </Card>
          );
        })
      )}

      {/* Smart Distribution Confirmation Modal */}
      <Modal visible={distributeModalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 20,
              gap: 14,
              maxHeight: '85%',
            }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <RtlText style={{ fontWeight: '900', fontSize: 17 }}>پیش‌نمایش پخش هوشمند مباحث</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                  توزیع متوازن در ایستگاه‌های جبرانی و روزهای سبک آینده
                </RtlText>
              </View>
              <Pressable onPress={() => setDistributeModalVisible(false)}>
                <Icon android="close" ios="xmark" color={colors.text} size={24} />
              </Pressable>
            </View>

            <Card style={{ backgroundColor: colors.tealSoft, borderColor: `${colors.teal}55`, gap: 4 }}>
              <RtlText style={{ color: colors.teal, fontWeight: '900', fontSize: 12 }}>
                💡 تضمین ثبات: هیچ برنامه‌ای حذف یا جابه‌جا نمی‌شود.
              </RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
                این مباحث صرفاً به عنوان پارت‌های مطالعه جبرانی با برچسب مشخص به روزهای سبک آینده اضافه می‌شوند.
              </RtlText>
            </Card>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
              {stagedDistribution?.distribution.map((item, index) => {
                const accent = courseColor(item.missedPart.part.course, colors.primary);
                return (
                  <View
                    key={`${item.targetDayId}-${item.missedPart.dayId}-${index}`}
                    style={{
                      flexDirection: 'row-reverse',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.background,
                      borderRightWidth: 3,
                      borderRightColor: accent,
                    }}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <RtlText style={{ color: accent, fontWeight: '800', fontSize: 11 }}>
                        {item.missedPart.part.course}
                      </RtlText>
                      <RtlText numberOfLines={1} style={{ fontWeight: '900', fontSize: 12 }}>
                        {item.missedPart.part.title}
                      </RtlText>
                      <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>
                        جاافتاده از روز {faNumber(item.missedPart.dayNumber)} ({item.missedPart.persianDate})
                      </RtlText>
                    </View>

                    <View style={{ alignItems: 'flex-start', gap: 2 }}>
                      <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                        <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 10 }}>
                          انتقال به: {item.targetDayName}
                        </RtlText>
                      </View>
                      <RtlText style={{ color: colors.secondaryText, fontSize: 9 }}>
                        {item.targetPersianDate}
                      </RtlText>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <View style={{ gap: 8 }}>
              <PrimaryButton
                title="تأیید و اعمال در تقویم برنامه"
                icon={<Icon android="check_circle" ios="checkmark.circle.fill" color="#FFFFFF" size={20} />}
                onPress={() => void handleConfirmSmartDistribution()}
              />
              <PrimaryButton
                secondary
                title="انصراف"
                onPress={() => setDistributeModalVisible(false)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
