import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, Share, Switch, TextInput, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SectionTitle, SegmentedControl } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { DEFAULT_START_ISO, TOTAL_DAYS } from '@/lib/plan';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { addDays, daysBetweenIso, faNumber, formatMinutes, persianLongDate, todayIso } from '@/lib/format';
import { getMissedParts } from '@/lib/missed';
import { buildReviewEvents } from '@/lib/reviews';
import {
  openBatteryOptimizationSettings,
  openExactAlarmSettings,
  triggerTestNotification,
} from '@/lib/notifications';
import { generateCatchupPlanPdf, generateWeeklyReportPdf, generateWrongQuestionsPdf } from '@/lib/pdf-reports';
import { getStorageDiagnostics } from '@/lib/storage';
import type { ExamTarget } from '@/types/app';

export default function SettingsScreen() {
  const {
    state,
    storageSource,
    updateSettings,
    createBackup,
    restoreBackup,
    importBackupJson,
    resetData,
    exportCsv,
    addExamTarget,
    deleteExamTarget,
    setPrimaryExamTarget,
  } = useAppState();
  const { colors } = useAppTheme();
  const [name, setName] = useState(state.settings.name);
  const [geminiKey, setGeminiKey] = useState(state.settings.geminiApiKey ?? '');
  const [mentorContact, setMentorContact] = useState(state.settings.mentorContact ?? '');
  const [storageHealth, setStorageHealth] = useState({ sqliteActive: true, jsonExists: true, autoBackupExists: true });
  const { days, today } = usePlan();
  const [testNotificationSent, setTestNotificationSent] = useState(false);
  const [addExamModal, setAddExamModal] = useState(false);

  useEffect(() => {
    void getStorageDiagnostics().then(setStorageHealth);
  }, [state.lastSavedAt]);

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

  // New Exam Form
  const [examTitle, setExamTitle] = useState('');
  const [examDateIso, setExamDateIso] = useState('2027-05-06');
  const [examPersianDate, setExamPersianDate] = useState('پنجشنبه ۱۶ اردیبهشت ۱۴۰۶');
  const [examNotes, setExamNotes] = useState('');

  // Security PIN Lock (8422) for destructive actions
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    action: () => Promise<void> | void;
  } | null>(null);

  function requestProtectedAction(title: string, description: string, action: () => Promise<void> | void) {
    setPendingAction({ title, description, action });
    setPinInput('');
    setPinError('');
    setPinModalVisible(true);
  }

  function handleVerifyPin() {
    if (pinInput.trim() === '8422') {
      const act = pendingAction?.action;
      setPinModalVisible(false);
      setPinInput('');
      setPinError('');
      setPendingAction(null);
      if (act) {
        void act();
      }
    } else {
      setPinError('کد امنیتی نادرست است');
      Alert.alert('خطای امنیتی', 'کد امنیتی نادرست است. عملیات لغو گردید.');
    }
  }

  async function handleTestNotification() {
    const success = await triggerTestNotification(
      '🔔 اعلان تستی مسیر مدرسه پرو',
      'نوتیفیکیشن‌های محلی با موفقیت روی دستگاه فعال و برنامه‌ریزی شدند.',
    );
    if (success) {
      setTestNotificationSent(true);
      setTimeout(() => setTestNotificationSent(false), 3000);
      Alert.alert('ارسال شد', 'نوتیفیکیشن محلی ارسال شد؛ وضعیت در پنل اعلان‌های گوشی شما نمایش می‌یابد.');
    } else {
      Alert.alert('توجه', 'اجازه ارسال اعلان روی دستگاه داده نشده است یا در محیط وب اجرا می‌شود.');
    }
  }

  async function handleCreateCustomExam() {
    if (!examTitle.trim()) {
      Alert.alert('خطا', 'لطفاً عنوان آزمون را وارد کنید.');
      return;
    }
    await addExamTarget({
      title: examTitle.trim(),
      dateIso: examDateIso.trim(),
      persianDate: examPersianDate.trim() || examDateIso.trim(),
      notes: examNotes.trim(),
      isPrimary: false,
    });
    setAddExamModal(false);
    setExamTitle('');
    Alert.alert('ثبت شد', 'آزمون سفارشی جدید افزوده شد.');
  }

  // Auto-align plan to end right before active target exam (Protected by PIN 8422)
  async function handleAutoAlignPlanToExam(examDate: string) {
    // 114 days plan; to end 3 days before exam:
    const targetEndDate = addDays(examDate, -3);
    const newStartIso = addDays(targetEndDate, -(TOTAL_DAYS - 1));
    requestProtectedAction(
      'تغییر تاریخ شروع بر مبنای آزمون',
      `این عملیات تاریخ شروع کل برنامه ۱۱۴ روزه را به ${persianLongDate(newStartIso)} تغییر می‌دهد. جهت تایید نهایی، رمز امنیتی ۸۴۲۲ را وارد فرمایید.`,
      () => {
        void updateSettings({ planStartIso: newStartIso }).then(() => {
          Alert.alert(
            'برنامه‌ریزی شناور اعمال شد',
            `تاریخ شروع برنامه به ${persianLongDate(newStartIso)} تغییر یافت تا روز ۱۱۴ دوره دقیقاً ۳ روز قبل از موعد آزمون به پایان برسد.`,
          );
        });
      },
    );
  }

  async function backup() {
    try {
      const uri = await createBackup();
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/json',
          dialogTitle: 'ذخیره یا ارسال فایل پشتیبان مسیر مدرسه',
        });
      } else {
        await Share.share({ title: 'پشتیبان مسیر مدرسه', message: JSON.stringify(state, null, 2) });
      }
    } catch {
      Alert.alert('خطا', 'ساخت پشتیبان انجام نشد.');
    }
  }

  async function pickAndImportBackup() {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]?.uri) return;
      const raw = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const ok = await importBackupJson(raw);
      Alert.alert(
        ok ? 'بازیابی موفق' : 'فایل نامعتبر',
        ok
          ? 'تمام گزارش‌ها، تنظیمات و دفتر خطای فایل انتخاب‌شده با موفقیت در SQLite ذخیره شدند.'
          : 'فایل انتخاب‌شده ساختار معتبر پشتیبان مسیر مدرسه ندارد.',
      );
    } catch {
      Alert.alert('خطا', 'خواندن فایل پشتیبان انجام نشد.');
    }
  }

  async function toggleBiometrics(nextVal: boolean) {
    if (nextVal) {
      try {
        const hw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hw || !enrolled) {
          Alert.alert('عدم پشتیبانی', 'روی این دستگاه اثر انگشت یا قفل بیومتریک تعریف نشده است.');
          return;
        }
        const auth = await LocalAuthentication.authenticateAsync({
          promptMessage: 'تایید فعال‌سازی قفل اثر انگشت',
        });
        if (!auth.success) return;
      } catch {
        Alert.alert('خطا', 'امکان تایید بیومتریک وجود ندارد.');
        return;
      }
    }
    await updateSettings({ biometricLock: nextVal });
  }

  async function sendDailyMentorReport() {
    const todayLogs = state.studyLogs.filter((l) => l.studiedIso === today);
    const todayMins = todayLogs.reduce((s, l) => s + l.durationMinutes, 0);
    const todayTests = todayLogs.reduce((s, l) => s + l.tests, 0);
    const msg =
      `📊 گزارش روزانه مسیر مدرسه\n` +
      `👤 داوطلب: ${state.settings.name}\n` +
      `📅 تاریخ: ${persianLongDate(today)}\n` +
      `⏱ مطالعه امروز: ${formatMinutes(todayMins)}\n` +
      `✅ تست امروز: ${faNumber(todayTests)} تست\n` +
      `📝 مجموع کل گزارش‌ها: ${faNumber(state.studyLogs.length)} پارت` +
      (mentorContact.trim() ? `\n🤝 مخاطب / مشاور: ${mentorContact.trim()}` : '');
    await Share.share({ title: 'گزارش روزانه مسیر مدرسه', message: msg });
  }

  async function restore() {
    const restored = await restoreBackup();
    Alert.alert(
      restored ? 'بازیابی انجام شد' : 'پشتیبانی پیدا نشد',
      restored ? 'آخرین نسخه پشتیبان با موفقیت بازیابی شد.' : 'ابتدا یک نسخه پشتیبان ایجاد کنید.',
    );
  }

  async function shareCsv() {
    await Share.share({ title: 'خروجی گزارش مطالعه', message: exportCsv() });
  }

  const activeExam =
    state.examTargets.find((e) => e.id === state.settings.targetExamId) ||
    state.examTargets.find((e) => e.isPrimary) ||
    state.examTargets[0];

  return (
    <Screen>
      <Header title="تنظیمات" subtitle="شخصی‌سازی، آزمون‌های هدف و اعلان‌ها" />

      <SectionTitle title="حساب کاربری" />
      <Card>
        <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>نام نمایشی</RtlText>
        <TextInput
          value={name}
          onChangeText={setName}
          onBlur={() => void updateSettings({ name: name.trim() || 'دانش‌آموز پرتلاش' })}
          placeholder="نام شما"
          placeholderTextColor={colors.mutedText}
          style={{
            color: colors.text,
            backgroundColor: colors.background,
            borderRadius: 14,
            minHeight: 50,
            paddingHorizontal: 14,
            textAlign: 'right',
            writingDirection: 'rtl',
            fontFamily: 'Vazirmatn-Regular',
          }}
        />
        <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>پایه تحصیلی (متوسطه دوم)</RtlText>
        <SegmentedControl
          value={state.settings.grade ?? 'دوازدهم'}
          onChange={(value) => void updateSettings({ grade: value as 'دهم' | 'یازدهم' | 'دوازدهم' })}
          items={[
            { key: 'دهم', label: 'دهم' },
            { key: 'یازدهم', label: 'یازدهم' },
            { key: 'دوازدهم', label: 'دوازدهم' },
          ]}
        />
        <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>رشته تحصیلی</RtlText>
        <SegmentedControl
          value={state.settings.field ?? 'تجربی'}
          onChange={(value) => void updateSettings({ field: value as 'تجربی' | 'ریاضی' | 'انسانی' })}
          items={[
            { key: 'تجربی', label: 'تجربی' },
            { key: 'ریاضی', label: 'ریاضی' },
            { key: 'انسانی', label: 'انسانی' },
          ]}
        />
        <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>حالت نمایش</RtlText>
        <SegmentedControl
          value={state.settings.theme}
          onChange={(value) => void updateSettings({ theme: value as 'system' | 'light' | 'dark' })}
          items={[
            { key: 'system', label: 'سیستم' },
            { key: 'light', label: 'روشن' },
            { key: 'dark', label: 'تیره' },
          ]}
        />
      </Card>

      {/* Requirement 3: Custom Exam Targets & Floating Planning */}
      <SectionTitle
        title="تعریف آزمون‌های شخصی‌سازی‌شده و برنامه‌ریزی شناور"
        action={
          <Pressable onPress={() => setAddExamModal(true)}>
            <RtlText style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>+ آزمون جدید</RtlText>
          </Pressable>
        }
      />
      <Card style={{ gap: 12 }}>
        <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 20 }}>
          آزمون هدف خود (مثلاً آزمون اسفند یا شهریور) را انتخاب کنید تا شمارش معکوس و سرعت شناور مطالعه به صورت خودکار تنظیم شود:
        </RtlText>

        <View style={{ gap: 8 }}>
          {state.examTargets.map((exam) => {
            const isSelected = activeExam?.id === exam.id;
            const daysLeft = Math.max(0, daysBetweenIso(today, exam.dateIso));
            return (
              <Pressable
                key={exam.id}
                onPress={() => void setPrimaryExamTarget(exam.id)}
                style={{
                  flexDirection: 'row-reverse',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: isSelected ? colors.primarySoft : colors.background,
                  borderWidth: 1.5,
                  borderColor: isSelected ? colors.primary : colors.border,
                }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                    <RtlText style={{ fontWeight: '900', fontSize: 13, color: isSelected ? colors.primary : colors.text }}>
                      {exam.title}
                    </RtlText>
                    {isSelected ? (
                      <View style={{ backgroundColor: colors.primary, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                        <RtlText style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800' }}>آزمون اصلی</RtlText>
                      </View>
                    ) : null}
                  </View>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                    {exam.persianDate || exam.dateIso} • {faNumber(daysLeft)} روز باقی‌مانده
                  </RtlText>
                  {exam.notes ? <RtlText style={{ color: colors.mutedText, fontSize: 10 }}>{exam.notes}</RtlText> : null}
                </View>
                {state.examTargets.length > 1 ? (
                  <Pressable onPress={() => void deleteExamTarget(exam.id)} style={{ padding: 6 }}>
                    <Icon android="delete" ios="trash" color={colors.red} size={18} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {activeExam ? (
          <PrimaryButton
            secondary
            title="انطباق هوشمند تقویم برنامه با این آزمون"
            icon={<Icon android="auto_fix_high" ios="wand.and.stars" color={colors.primary} size={18} />}
            onPress={() => void handleAutoAlignPlanToExam(activeExam.dateIso)}
          />
        ) : null}
      </Card>

      <SectionTitle title="تاریخ شروع برنامه" />
      <Card>
        <RtlText style={{ fontWeight: '900' }}>روز اول: {days[0].dayName} {persianLongDate(state.settings.planStartIso)}</RtlText>
        <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
          پایان برنامه: {persianLongDate(days[days.length - 1].isoDate)}. با تغییر این تاریخ، همه روزها و مرورها روی تقویم جابه‌جا می‌شوند.
        </RtlText>
        <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
          {[
            { label: '−۱ روز', delta: -1 },
            { label: '+۱ روز', delta: 1 },
            { label: '−۷ روز', delta: -7 },
            { label: '+۷ روز', delta: 7 },
          ].map((item) => (
            <Pressable
              key={item.label}
              onPress={() =>
                requestProtectedAction(
                  'تغییر تاریخ شروع برنامه',
                  `آیا مطمئن هستید که می‌خواهید تاریخ شروع برنامه به ${persianLongDate(addDays(state.settings.planStartIso, item.delta))} تغییر یابد؟ لطفاً رمز امنیتی ۸۴۲۲ را وارد کنید.`,
                  () => void updateSettings({ planStartIso: addDays(state.settings.planStartIso, item.delta) }),
                )
              }
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: 13,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <RtlText style={{ color: colors.primary, fontWeight: '800', fontSize: 12, textAlign: 'center' }}>
                {item.label}
              </RtlText>
            </Pressable>
          ))}
        </View>
        <PrimaryButton
          secondary
          title="شروع از امروز"
          onPress={() =>
            requestProtectedAction(
              'شروع برنامه از امروز',
              'آیا مطمئن هستید که می‌خواهید تاریخ شروع کل برنامه ۱۱۴ روزه را به امروز تغییر دهید؟ برای تایید، رمز امنیتی ۸۴۲۲ را وارد نمایید.',
              () => void updateSettings({ planStartIso: todayIso() }),
            )
          }
        />
        <PrimaryButton
          secondary
          title="بازگشت به ۳۰ آبان ۱۴۰۵"
          onPress={() =>
            requestProtectedAction(
              'بازنشانی تاریخ شروع به مقدار اولیه',
              'آیا مطمئن هستید که می‌خواهید تاریخ شروع برنامه به مقدار پیش‌فرض ۳۰ آبان ۱۴۰۵ بازگردد؟ رمز امنیتی ۸۴۲۲ را وارد فرمایید.',
              () => void updateSettings({ planStartIso: DEFAULT_START_ISO }),
            )
          }
        />
      </Card>

      <SectionTitle title="هدف‌گذاری هفتگی" />
      <Card>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="track_changes" ios="target" color={colors.primary} size={25} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <RtlText style={{ fontWeight: '900' }}>زمان هدف مطالعه</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>در خانه و گزارش‌ها نمایش داده می‌شود.</RtlText>
          </View>
        </View>
        <SegmentedControl
          value={String(state.settings.weeklyGoalMinutes)}
          onChange={(value) => void updateSettings({ weeklyGoalMinutes: Number(value) })}
          items={[
            { key: '1680', label: '۲۸ ساعت' },
            { key: '2340', label: '۳۹ ساعت' },
            { key: '2700', label: '۴۵ ساعت' },
          ]}
        />
      </Card>

      {/* Requirement 1: Real Local Notifications */}
      <SectionTitle title="نوتیفیکیشن‌های محلی واقعی دستگاه" />
      <Card style={{ gap: 12 }}>
        {[
          {
            key: 'notifications' as const,
            title: 'یادآور صبحگاهی مطالعه',
            subtitle: `ارسال اعلان روزانه در ساعت ${state.settings.notificationTime || '۰۸:۳۰'}`,
          },
          {
            key: 'reviewReminder' as const,
            title: 'هشدار مرورهای سررسید',
            subtitle: 'برجسته‌سازی مرورهای عقب‌افتاده در زمان مقرر',
          },
          {
            key: 'eveningReminder' as const,
            title: 'یادآور شبانگاهی ثبت گزارش',
            subtitle: 'ارسال اعلان در ساعت ۲۱:۳۰ جهت تکمیل دفترچه مطالعه',
          },
        ].map((item) => (
          <View key={item.key} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <RtlText style={{ fontWeight: '800' }}>{item.title}</RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{item.subtitle}</RtlText>
            </View>
            <Switch
              value={Boolean(state.settings[item.key])}
              onValueChange={(value) => void updateSettings({ [item.key]: value })}
              trackColor={{ false: colors.track, true: colors.primarySoft }}
              thumbColor={state.settings[item.key] ? colors.primary : colors.mutedText}
            />
          </View>
        ))}

        <PrimaryButton
          secondary
          title={testNotificationSent ? 'اعلان ارسال شد ✓' : 'تست ارسال فوری نوتیفیکیشن'}
          icon={<Icon android="notifications_active" ios="bell.badge.fill" color={colors.primary} size={20} />}
          onPress={() => void handleTestNotification()}
        />

        <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              secondary
              title="مستثنی باتری‌سیور"
              onPress={() => void openBatteryOptimizationSettings()}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              secondary
              title="مجوز آلارم دقیق"
              onPress={() => void openExactAlarmSettings()}
            />
          </View>
        </View>
      </Card>

      <SectionTitle title="امنیت، صفحه تمرکز و دستیار هوشمند" />
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <RtlText style={{ fontWeight: '800' }}>قفل اثر انگشت / تشخیص چهره</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              محافظت از ورود به گزارش‌ها و دفتر خطای تست
            </RtlText>
          </View>
          <Switch
            value={Boolean(state.settings.biometricLock)}
            onValueChange={(v) => void toggleBiometrics(v)}
            trackColor={{ false: colors.track, true: colors.primarySoft }}
            thumbColor={state.settings.biometricLock ? colors.primary : colors.mutedText}
          />
        </View>

        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <RtlText style={{ fontWeight: '800' }}>روشن ماندن صفحه حین تمرکز</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              جلوگیری از خاموش شدن نمایشگر در زمان اجرای پومودورو
            </RtlText>
          </View>
          <Switch
            value={state.settings.keepScreenAwake !== false}
            onValueChange={(v) => void updateSettings({ keepScreenAwake: v })}
            trackColor={{ false: colors.track, true: colors.primarySoft }}
            thumbColor={state.settings.keepScreenAwake !== false ? colors.primary : colors.mutedText}
          />
        </View>

        <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>نام یا آیدی مشاور / هم‌خوان</RtlText>
        <TextInput
          value={mentorContact}
          onChangeText={setMentorContact}
          onBlur={() => void updateSettings({ mentorContact: mentorContact.trim() })}
          placeholder="مثلاً: دکتر رضایی یا @mentor_id"
          placeholderTextColor={colors.mutedText}
          style={{ color: colors.text, backgroundColor: colors.background, borderRadius: 12, padding: 11, textAlign: 'right', fontFamily: 'Vazirmatn-Regular' }}
        />

        <PrimaryButton
          secondary
          title="ارسال فوری گزارش امروز به مشاور / هم‌خوان"
          icon={<Icon android="send" ios="paperplane.fill" color={colors.teal} size={18} />}
          onPress={() => void sendDailyMentorReport()}
        />

        <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>کلید اختیاری Gemini API (برای گفتگو با دستیار AI)</RtlText>
        <TextInput
          value={geminiKey}
          onChangeText={setGeminiKey}
          onBlur={() => void updateSettings({ geminiApiKey: geminiKey.trim() })}
          placeholder="AIzaSy... (اختیاری)"
          placeholderTextColor={colors.mutedText}
          secureTextEntry
          style={{ color: colors.text, backgroundColor: colors.background, borderRadius: 12, padding: 11, textAlign: 'left', fontFamily: 'Vazirmatn-Regular' }}
        />
      </Card>

      {/* Requirement 4: PDF Export Shortcuts */}
      <SectionTitle title="خروجی‌های PDF شکیل و کارنامه‌های رسمی" />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {[
          {
            title: 'استخراج کارنامه عملکرد هفتگی (PDF)',
            icon: ['assessment', 'chart.bar.doc.horizontal'] as const,
            action: async () => {
              const exactIndex = days.findIndex((item) => item.isoDate === today);
              const currentIndex = exactIndex >= 0 ? exactIndex : today < days[0].isoDate ? 0 : days.length - 1;
              const currentWeekDays = days.slice(Math.max(0, currentIndex - 6), currentIndex + 1);
              const currentWeekNumber = currentWeekDays[0]?.week ?? 1;
              const weekStartIso = currentWeekDays[0]?.isoDate ?? days[0].isoDate;
              const weekEndIso = currentWeekDays[currentWeekDays.length - 1]?.isoDate ?? days[6].isoDate;
              const weekPlanned = currentWeekDays.reduce((s, d) => s + d.plannedMinutes, 0) || state.settings.weeklyGoalMinutes;
              const currentWeekDayIds = new Set(currentWeekDays.map((d) => d.id));
              const currentWeekLogs = state.studyLogs.filter((l) => currentWeekDayIds.has(l.dayId));

              await generateWeeklyReportPdf({
                settings: state.settings,
                weekNumber: currentWeekNumber,
                startDateIso: weekStartIso,
                endDateIso: weekEndIso,
                studyLogs: currentWeekLogs,
                plannedMinutes: weekPlanned,
                days: currentWeekDays,
              });
            },
          },
          {
            title: 'استخراج دفترچه تحلیل خطاهای تست (PDF)',
            icon: ['fact_check', 'checklist'] as const,
            action: async () => {
              await generateWrongQuestionsPdf({
                settings: state.settings,
                testErrors: state.testErrors,
              });
            },
          },
          {
            title: 'استخراج برنامه جبرانی و نجات (PDF)',
            icon: ['healing', 'cross.case.fill'] as const,
            action: async () => {
              await generateCatchupPlanPdf({
                settings: state.settings,
                missedParts,
                overdueReviews,
                overdueReviewCount: overdueReviews.length,
              });
            },
          },
        ].map((item, index) => (
          <Pressable
            key={item.title}
            onPress={() => void item.action()}
            style={({ pressed }) => ({
              flexDirection: 'row-reverse',
              alignItems: 'center',
              gap: 12,
              minHeight: 56,
              paddingHorizontal: 16,
              borderBottomWidth: index < 2 ? 1 : 0,
              borderBottomColor: colors.divider,
              opacity: pressed ? 0.65 : 1,
            })}>
            <Icon android={item.icon[0]} ios={item.icon[1]} color={colors.primary} size={22} />
            <RtlText style={{ flex: 1, fontWeight: '700', fontSize: 13 }}>{item.title}</RtlText>
            <Icon android="chevron_left" ios="chevron.left" color={colors.mutedText} size={18} />
          </Pressable>
        ))}
      </Card>

      <SectionTitle title="پایداری داده‌ها و پشتیبان‌گیری" />
      <Card style={{ backgroundColor: colors.tealSoft, borderColor: `${colors.teal}55`, gap: 6 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
          <Icon android="verified_user" ios="checkmark.shield.fill" color={colors.teal} size={22} />
          <RtlText style={{ fontWeight: '900', fontSize: 13, color: colors.teal }}>
            ذخیره‌سازی ضدپاک‌شدن فعال است ({storageHealth.sqliteActive ? 'SQLite WAL + بکاپ اتمیک' : 'بکاپ دوگانه اتمیک'})
          </RtlText>
        </View>
        <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>
          منبع بارگذاری فعلی: {storageSource} • کل ثبت‌های مطالعه: {faNumber(state.studyLogs.length)} • آخرین ثبت قطعی روی دیسک:{' '}
          {state.lastSavedAt ? state.lastSavedAt.slice(0, 19).replace('T', ' ') : 'هم‌اکنون'}
        </RtlText>
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {[
          { title: 'پشتیبان‌گیری و اشتراک فایل JSON (تلگرام/درایو)', icon: ['cloud_upload', 'icloud.and.arrow.up'] as const, action: backup },
          { title: 'انتخاب و بازیابی فایل پشتیبان از حافظه گوشی', icon: ['folder_open', 'doc.badge.plus'] as const, action: pickAndImportBackup },
          { title: 'بازیابی سریع آخرین پشتیبان داخلی', icon: ['restore', 'arrow.counterclockwise.icloud'] as const, action: restore },
          { title: 'خروجی اکسل‌خوان (CSV)', icon: ['table_view', 'tablecells'] as const, action: shareCsv },
        ].map((item, index) => (
          <Pressable
            key={item.title}
            onPress={() => void item.action()}
            style={({ pressed }) => ({
              flexDirection: 'row-reverse',
              alignItems: 'center',
              gap: 12,
              minHeight: 58,
              paddingHorizontal: 16,
              borderBottomWidth: index < 3 ? 1 : 0,
              borderBottomColor: colors.divider,
              opacity: pressed ? 0.65 : 1,
            })}>
            <Icon android={item.icon[0]} ios={item.icon[1]} color={colors.primary} size={23} />
            <RtlText style={{ flex: 1, fontWeight: '700', fontSize: 13 }}>{item.title}</RtlText>
            <Icon android="chevron_left" ios="chevron.left" color={colors.mutedText} size={19} />
          </Pressable>
        ))}
      </Card>

      <SectionTitle title="درباره برنامه و فونت" />
      <Card>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 13 }}>
          <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Icon android="menu_book" ios="book.fill" color="#FFFFFF" size={29} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <RtlText style={{ fontWeight: '900', fontSize: 17 }}>{seedData.meta.appName}</RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
              نسخه ۱.۴.۰ حرفه‌ای • تایپوگرافی پرمیوم وزیرمتن (Vazirmatn)
            </RtlText>
          </View>
        </View>
        <RtlText selectable style={{ color: colors.secondaryText, lineHeight: 22, fontSize: 12 }}>
          {seedData.meta.title} — {seedData.meta.method}. ویژه داوطلبان کنکور ارشد ریاضی (وزارت علوم و بهداشت)، هماهنگ با شرایط داوطلبان متأهل و شاغل آموزشی؛ مجهز به قفل امنیتی تایید دو مرحله‌ای (رمز ۸۴۲۲) جهت حفظ ۱۰۰٪ داده‌ها، تایپوگرافی وزیرمتن و ماتریس سرعت مطالعه.
        </RtlText>
      </Card>

      <PrimaryButton
        secondary
        title="پاک‌کردن همه ثبت‌ها (قفل امنیتی ۸۴۲۲)"
        icon={<Icon android="delete_forever" ios="trash.fill" color={colors.red} size={22} />}
        onPress={() =>
          requestProtectedAction(
            'پاک‌کردن همه ثبت‌ها',
            'این عملیات تمامی ثبت‌های مطالعه، مرورها و دفتر خطای شما را بازنشانی می‌کند. برای اجرای نهایی، رمز امنیتی ۸۴۲۲ را وارد نمایید.',
            () => {
              void resetData().then(() => {
                Alert.alert('انجام شد', 'اطلاعات با موفقیت بازنشانی شد.');
              });
            },
          )
        }
      />

      {/* Security PIN Modal (8422) */}
      <Modal visible={pinModalVisible} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 24, padding: 24, width: '100%', maxWidth: 360, gap: 16, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: `${colors.red}18`, alignItems: 'center', justifyContent: 'center' }}>
                <Icon android="lock" ios="lock.fill" color={colors.red} size={24} />
              </View>
              <View style={{ flex: 1 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 16 }}>تایید امنیتی دو مرحله‌ای</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>{pendingAction?.title || 'عملیات حساس'}</RtlText>
              </View>
            </View>

            <RtlText style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 20, textAlign: 'right' }}>
              {pendingAction?.description || 'این عملیات باعث تغییر داده‌ها یا تاریخ برنامه می‌شود. جهت تایید و اجرا، رمز امنیتی (۸۴۲۲) را وارد فرمایید.'}
            </RtlText>

            <View style={{ gap: 6 }}>
              <TextInput
                value={pinInput}
                onChangeText={(text) => {
                  setPinInput(text);
                  if (pinError) setPinError('');
                }}
                placeholder="رمز امنیتی (مثلاً 8422)"
                placeholderTextColor={colors.mutedText}
                keyboardType="numeric"
                secureTextEntry
                maxLength={8}
                style={{
                  backgroundColor: colors.background,
                  borderRadius: 14,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  color: colors.text,
                  textAlign: 'center',
                  fontSize: 18,
                  fontWeight: '900',
                  borderWidth: 1,
                  borderColor: pinError ? colors.red : colors.border,
                }}
              />
              {pinError ? (
                <RtlText style={{ color: colors.red, fontSize: 11, textAlign: 'center', fontWeight: '800' }}>
                  {pinError}
                </RtlText>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
              <Pressable
                onPress={handleVerifyPin}
                style={{
                  flex: 1,
                  backgroundColor: colors.red,
                  paddingVertical: 12,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <RtlText style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>تایید و اجرا</RtlText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPinModalVisible(false);
                  setPinInput('');
                  setPinError('');
                  setPendingAction(null);
                }}
                style={{
                  flex: 1,
                  backgroundColor: colors.background,
                  paddingVertical: 12,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: colors.border,
                }}>
                <RtlText style={{ color: colors.secondaryText, fontWeight: '800', fontSize: 13 }}>انصراف</RtlText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Add Custom Exam */}
      <Modal visible={addExamModal} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 14 }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <RtlText style={{ fontWeight: '900', fontSize: 17 }}>تعریف آزمون هدف جدید</RtlText>
              <Pressable onPress={() => setAddExamModal(false)}>
                <Icon android="close" ios="xmark" color={colors.text} size={24} />
              </Pressable>
            </View>

            <TextInput
              value={examTitle}
              onChangeText={setExamTitle}
              placeholder="عنوان آزمون (مثلاً: آزمون آزمایشی سنجش یا کنکور اسفند)"
              placeholderTextColor={colors.mutedText}
              style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
            />

            <TextInput
              value={examDateIso}
              onChangeText={setExamDateIso}
              placeholder="تاریخ میلادی (YYYY-MM-DD مانند 2027-02-26)"
              placeholderTextColor={colors.mutedText}
              style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
            />

            <TextInput
              value={examPersianDate}
              onChangeText={setExamPersianDate}
              placeholder="عنوان فارسی تاریخ (مثلاً: جمعه ۷ اسفند ۱۴۰۵)"
              placeholderTextColor={colors.mutedText}
              style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
            />

            <TextInput
              value={examNotes}
              onChangeText={setExamNotes}
              placeholder="یادداشت و هدف‌گذاری تراز"
              placeholderTextColor={colors.mutedText}
              style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
            />

            <PrimaryButton title="ثبت و ذخیره آزمون" onPress={() => void handleCreateCustomExam()} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
