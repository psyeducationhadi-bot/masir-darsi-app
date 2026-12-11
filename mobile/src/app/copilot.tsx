import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { analyzeMajorMinorBalance } from '@/lib/balance-analysis';
import { askGeminiCopilot, generateOfflineCopilotAdvice } from '@/lib/clinical-insights';
import { getMissedParts } from '@/lib/missed';
import { calculatePaceMatrix } from '@/lib/pace-matrix';
import { buildReviewEvents } from '@/lib/reviews';

const QUICK_PROMPTS = [
  'بر اساس عملکرد این هفته، اولویت فردا چی باشه؟',
  'چطور حجم مرورهای معوقه رو بدون استرس جمع کنم؟',
  'توصیه بالینی برای بالا بردن درصد آسیب‌شناسی و بالینی چیه؟',
];

export default function CopilotScreen() {
  const { state } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();

  const [question, setQuestion] = useState('');
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const missedCount = useMemo(
    () => getMissedParts(days, state.studyLogs, today, state.dayDutyMode).length,
    [days, state.studyLogs, today, state.dayDutyMode],
  );
  const overdueReviewsCount = useMemo(
    () =>
      buildReviewEvents(days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets).filter(
        (e) => e.status === 'overdue',
      ).length,
    [days, state.studyLogs, state.reviewLogs, today, state.reviewCrisisOffsets],
  );

  const offlineInsights = useMemo(
    () => generateOfflineCopilotAdvice(state, days, today, missedCount, overdueReviewsCount),
    [state, days, today, missedCount, overdueReviewsCount],
  );

  const contextSummary = useMemo(() => {
    const pace = calculatePaceMatrix(state.studyLogs);
    const bal = analyzeMajorMinorBalance(state.studyLogs, state.majorCourseIds);
    const totalHours = Math.round(state.studyLogs.reduce((s, l) => s + l.durationMinutes, 0) / 60);
    return [
      `نام داوطلب: ${state.settings.name}`,
      `مجموع مطالعه ثبت‌شده: ${totalHours} ساعت (${state.studyLogs.length} لاگ)`,
      `پارت‌های جاافتاده: ${missedCount} | مرورهای معوقه: ${overdueReviewsCount}`,
      `خطاهای تست باز: ${state.testErrors.filter((e) => e.status !== 'رفع‌شده').length}`,
      `سرعت مطالعه: ${pace.overallReadingPace} صفحه/ساعت | ${pace.overallSecondsPerQuestion} ثانیه/تست`,
      `بالانس ماژور/مینور: ${bal.majorPercentage}% ماژور / ${bal.minorPercentage}% مینور`,
    ].join('\n');
  }, [state, missedCount, overdueReviewsCount]);

  async function handleAsk(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (!q) return;
    if (!state.settings.geminiApiKey?.trim()) {
      setErrorMsg(
        'برای مکالمه پیشرفته با هوش مصنوعی Gemini، می‌توانید کلید API رایگان خود را در تنظیمات وارد کنید. تحلیل‌های آفلاین زیر همیشه بدون نیاز به اینترنت در دسترس هستند.',
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const answer = await askGeminiCopilot(state.settings.geminiApiKey, q, contextSummary);
      setAiReply(answer);
      if (!promptText) setQuestion('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ارتباط با سرویس هوش مصنوعی.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Header
        title="دستیار هوشمند بالینی (Copilot)"
        subtitle="تحلیلگر آفلاین وضعیت مطالعه + منتور هوش مصنوعی Gemini"
      />

      <SectionTitle title="تشخیص هوشمند وضعیت فعلی شما (آفلاین)" />
      {offlineInsights.map((ins, idx) => {
        const badgeColor =
          ins.severity === 'critical' ? colors.red : ins.severity === 'warn' ? colors.orange : colors.teal;
        return (
          <Card
            key={`${ins.category}-${idx}`}
            style={{
              borderRightWidth: 5,
              borderRightColor: badgeColor,
              backgroundColor: ins.severity === 'critical' ? colors.redSoft : colors.surface,
              gap: 6,
            }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
              <Icon
                android={ins.severity === 'good' ? 'check_circle' : 'auto_awesome'}
                ios={ins.severity === 'good' ? 'checkmark.circle.fill' : 'sparkles'}
                color={badgeColor}
                size={20}
              />
              <RtlText style={{ fontWeight: '900', fontSize: 13, color: badgeColor, flex: 1 }}>
                {ins.title}
              </RtlText>
            </View>
            <RtlText selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 20 }}>
              {ins.body}
            </RtlText>
          </Card>
        );
      })}

      <SectionTitle title="گفت‌وگو با منتور هوش مصنوعی (Gemini)" />
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
          {QUICK_PROMPTS.map((p) => (
            <Pressable
              key={p}
              onPress={() => {
                setQuestion(p);
                void handleAsk(p);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 12,
                backgroundColor: colors.primarySoft,
                borderWidth: 1,
                borderColor: `${colors.primary}44`,
              }}>
              <RtlText style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>{p}</RtlText>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={question}
          onChangeText={setQuestion}
          multiline
          placeholder="سوال درسی، تست مبهم یا درخواست برنامه‌ریزی خود را بنویسید..."
          placeholderTextColor={colors.mutedText}
          style={{
            backgroundColor: colors.background,
            borderRadius: 14,
            padding: 12,
            color: colors.text,
            minHeight: 74,
            textAlign: 'right',
            fontFamily: 'Vazirmatn-Regular',
          }}
        />

        <PrimaryButton
          title={loading ? 'در حال تحلیل و نگارش پاسخ...' : 'ارسال به دستیار هوشمند'}
          icon={
            loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Icon android="psychology" ios="sparkles" color="#FFFFFF" size={20} />
            )
          }
          onPress={() => void handleAsk()}
        />

        {!state.settings.geminiApiKey?.trim() ? (
          <Pressable
            onPress={() => router.navigate('/(tabs)/settings')}
            style={{ padding: 10, borderRadius: 12, backgroundColor: colors.orangeSoft }}>
            <RtlText style={{ color: colors.orange, fontSize: 11, fontWeight: '800', textAlign: 'center' }}>
              کلید Gemini API در تنظیمات وارد نشده است (برای تنظیم اینجا را لمس کنید)
            </RtlText>
          </Pressable>
        ) : null}

        {errorMsg ? (
          <View style={{ padding: 10, borderRadius: 12, backgroundColor: colors.redSoft }}>
            <RtlText style={{ color: colors.red, fontSize: 11, lineHeight: 19 }}>{errorMsg}</RtlText>
          </View>
        ) : null}

        {aiReply ? (
          <Card style={{ backgroundColor: colors.tealSoft, borderColor: colors.teal, gap: 6 }}>
            <RtlText style={{ color: colors.teal, fontWeight: '900', fontSize: 12 }}>پاسخ منتور هوشمند:</RtlText>
            <RtlText selectable style={{ fontSize: 12, lineHeight: 22 }}>
              {aiReply}
            </RtlText>
          </Card>
        ) : null}
      </Card>
    </Screen>
  );
}
