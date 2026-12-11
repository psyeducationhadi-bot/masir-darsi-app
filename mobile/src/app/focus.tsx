import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import {
  Card,
  Header,
  Icon,
  PrimaryButton,
  ProgressRing,
  Rating,
  RtlText,
  Screen,
  SectionTitle,
} from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { faNumber, formatMinutes, todayIso } from '@/lib/format';
import {
  cancelScheduledNotification,
  scheduleFocusTimerNotification,
} from '@/lib/notifications';
import { courseColor, getPart, isReportable } from '@/lib/plan';
import type { StudyType } from '@/types/app';

type AmbientKind = 'none' | 'rain' | 'library' | 'whitenoise';
type TimerStage = 'wall_staring' | 'study';

const AMBIENT_OPTIONS: { key: AmbientKind; label: string; icon: string }[] = [
  { key: 'none', label: 'بی‌صدا', icon: 'volume_off' },
  { key: 'rain', label: 'باران آرام', icon: 'water_drop' },
  { key: 'library', label: 'کتابخانه', icon: 'local_library' },
  { key: 'whitenoise', label: 'نویز سفید', icon: 'graphic_eq' },
];

const WALL_PRESETS = [1, 2, 3, 5];
const STUDY_PRESETS = [25, 45, 50, 60, 90];

const STUDY_TYPES: { key: StudyType; label: string; icon: string }[] = [
  { key: 'reading', label: 'درسنامه / متنی', icon: 'menu_book' },
  { key: 'testing', label: 'تست‌زنی', icon: 'checklist' },
  { key: 'summary', label: 'خلاصه‌نویسی', icon: 'edit_note' },
  { key: 'review', label: 'مرور سریع', icon: 'autorenew' },
  { key: 'analysis', label: 'تحلیل تست و خطا', icon: 'psychology' },
];

export default function FocusScreen() {
  const params = useLocalSearchParams<{ dayId?: string; task?: string }>();
  const { state, addFocusSession, saveStudyLog } = useAppState();
  const { colors } = useAppTheme();
  const { days, today } = usePlan();

  const fallbackDay = days.find((item) => item.isoDate === today) ?? days[0];
  const day = days.find((item) => item.id === Number(params.dayId)) ?? fallbackDay;

  // Selected Task & Course
  const [taskNumber, setTaskNumber] = useState<number>(Math.max(1, Number(params.task) || 1));
  const activePart = getPart(day, taskNumber) ?? day.parts[0];
  const [selectedCourse, setSelectedCourse] = useState<string>(activePart?.course || seedData.courses[0].name);
  const [topicTitle, setTopicTitle] = useState<string>(activePart?.title || 'مطالعه و تست‌زنی آزاد');

  // Stages & Durations
  const [stage, setStage] = useState<TimerStage>('wall_staring');
  const [wallMinutes, setWallMinutes] = useState(3);
  const [studyMinutes, setStudyMinutes] = useState(50);
  const [remainingSeconds, setRemainingSeconds] = useState(wallMinutes * 60);
  const [running, setRunning] = useState(false);

  // Focus ergonomics & ambient
  const [keepAwake, setKeepAwake] = useState(state.settings.keepScreenAwake !== false);
  const [ambient, setAmbient] = useState<AmbientKind>('none');
  const [distractions, setDistractions] = useState(0);

  // Quick Post-Study Log Modal
  const [logModalVisible, setLogModalVisible] = useState(false);
  const [studyType, setStudyType] = useState<StudyType>('reading');
  const [understanding, setUnderstanding] = useState<number>(8);
  const [focusRating, setFocusRating] = useState<number>(4);
  const [energyRating, setEnergyRating] = useState<number>(4);
  const [pagesCount, setPagesCount] = useState<string>('0');
  const [testsCount, setTestsCount] = useState<string>('0');
  const [logNote, setLogNote] = useState<string>('');

  // Audio Players
  const rainPlayer = useAudioPlayer(require('../../assets/audio/rain.wav'));
  const libPlayer = useAudioPlayer(require('../../assets/audio/library.wav'));
  const wnPlayer = useAudioPlayer(require('../../assets/audio/whitenoise.wav'));
  const alarmPlayer = useAudioPlayer(require('../../assets/audio/alarm.wav'));

  const endAtRef = useRef<number | null>(null);
  const notifIdRef = useRef<string | null>(null);
  const appStateRef = useRef(AppState.currentState);
  const alarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => {});
  }, []);

  // Sync remaining seconds when changing presets in idle state
  useEffect(() => {
    if (!running) {
      if (stage === 'wall_staring') {
        setRemainingSeconds(wallMinutes * 60);
      } else {
        setRemainingSeconds(studyMinutes * 60);
      }
    }
  }, [wallMinutes, studyMinutes, stage, running]);

  // Keep screen awake while timer runs
  useEffect(() => {
    if (running && keepAwake) {
      void activateKeepAwakeAsync('focus-timer').catch(() => {});
    } else {
      void deactivateKeepAwake('focus-timer').catch(() => {});
    }
    return () => {
      void deactivateKeepAwake('focus-timer').catch(() => {});
    };
  }, [running, keepAwake]);

  // Ambient sound management
  useEffect(() => {
    const ambientMap: Record<Exclude<AmbientKind, 'none'>, typeof rainPlayer> = {
      rain: rainPlayer,
      library: libPlayer,
      whitenoise: wnPlayer,
    };

    Object.entries(ambientMap).forEach(([k, p]) => {
      try {
        p.loop = true;
        p.volume = 0.45;
        // Only play ambient sound during the deep study stage
        if (running && stage === 'study' && ambient === k) {
          p.play();
        } else {
          p.pause();
        }
      } catch {
        // ignore audio errors in web/emulator
      }
    });
  }, [ambient, running, stage, rainPlayer, libPlayer, wnPlayer]);

  // Real Audible Alarm Trigger with Auto-Cutoff
  function triggerRealAlarm(durationSeconds = 4) {
    try {
      if (alarmTimeoutRef.current) {
        clearTimeout(alarmTimeoutRef.current);
      }
      alarmPlayer.seekTo(0);
      alarmPlayer.play();
      alarmTimeoutRef.current = setTimeout(() => {
        try {
          alarmPlayer.pause();
        } catch {
          // ignore
        }
      }, durationSeconds * 1000);
    } catch {
      // ignore
    }
  }

  // Timer Tick & Automatic Dual-Stage Transition
  useEffect(() => {
    if (!running) {
      if (notifIdRef.current) {
        void cancelScheduledNotification(notifIdRef.current);
        notifIdRef.current = null;
      }
      return;
    }

    endAtRef.current = Date.now() + remainingSeconds * 1000;
    const taskName = stage === 'wall_staring' ? 'تکنیک رو به دیوار' : `مطالعه: ${selectedCourse}`;
    void scheduleFocusTimerNotification(remainingSeconds, taskName).then((id) => {
      notifIdRef.current = id;
    });

    const interval = setInterval(() => {
      const nextRemaining = Math.max(0, Math.ceil(((endAtRef.current ?? Date.now()) - Date.now()) / 1000));
      setRemainingSeconds(nextRemaining);

      if (nextRemaining === 0) {
        if (stage === 'wall_staring') {
          // Stage 1 -> Stage 2 Transition
          triggerRealAlarm(3.5);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          
          setStage('study');
          const studyTotalSeconds = studyMinutes * 60;
          setRemainingSeconds(studyTotalSeconds);
          endAtRef.current = Date.now() + studyTotalSeconds * 1000;

          Alert.alert(
            '🔔 زمان رو به دیوار تمام شد!',
            'ذهن شما آماده و مدار توجه فعال شد. تایمر مطالعه عمیق به صورت خودکار آغاز شد.',
            [{ text: 'بزن بریم' }],
          );
        } else {
          // Stage 2 Complete
          setRunning(false);
          notifIdRef.current = null;
          triggerRealAlarm(5);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

          void addFocusSession({
            dateIso: todayIso(),
            dayId: day.id,
            task: taskNumber,
            plannedMinutes: studyMinutes,
            actualMinutes: studyMinutes,
            distractionCount: distractions,
            ambientSound: ambient,
          });

          // Open Quick Log Modal
          setLogModalVisible(true);
        }
      }
    }, 1000);

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (appStateRef.current === 'active' && (nextState === 'background' || nextState === 'inactive')) {
        setDistractions((c) => c + 1);
      }
      appStateRef.current = nextState;
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
      if (notifIdRef.current) {
        void cancelScheduledNotification(notifIdRef.current);
        notifIdRef.current = null;
      }
    };
  }, [running, stage, wallMinutes, studyMinutes, selectedCourse, day.id, taskNumber, distractions, ambient]);

  // Format Time Label
  const timeLabel = useMemo(() => {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    return `${faNumber(mins)}:${faNumber(String(secs).padStart(2, '0'))}`;
  }, [remainingSeconds]);

  const totalCurrentStageDuration = (stage === 'wall_staring' ? wallMinutes : studyMinutes) * 60;
  const progressRatio = Math.max(0, Math.min(1, 1 - remainingSeconds / Math.max(1, totalCurrentStageDuration)));

  function handleReset() {
    setRunning(false);
    if (stage === 'wall_staring') {
      setRemainingSeconds(wallMinutes * 60);
    } else {
      setRemainingSeconds(studyMinutes * 60);
    }
    setDistractions(0);
  }

  function handleSkipToStudy() {
    setRunning(false);
    setStage('study');
    setRemainingSeconds(studyMinutes * 60);
  }

  function handleCourseSelect(courseName: string) {
    setSelectedCourse(courseName);
    const matchingPart = day.parts.find((p) => p.course === courseName);
    if (matchingPart) {
      setTaskNumber(matchingPart.task);
      setTopicTitle(matchingPart.title);
      if (matchingPart.kind === 'practice') setStudyType('testing');
      else if (matchingPart.kind === 'review') setStudyType('review');
      else setStudyType('reading');
    } else {
      setTopicTitle(`مطالعه و حل تست ${courseName}`);
    }
  }

  async function handleSaveQuickLog() {
    const duration = studyMinutes;
    const efficiency = Math.min(
      100,
      Math.round(
        (focusRating / 5) * 30 +
          (understanding / 10) * 40 +
          (energyRating / 5) * 30,
      ),
    );

    await saveStudyLog({
      dayId: day.id,
      task: taskNumber,
      course: selectedCourse,
      durationMinutes: duration,
      pages: Math.max(0, Number(pagesCount) || 0),
      tests: Math.max(0, Number(testsCount) || 0),
      reviews: 0,
      focus: focusRating,
      energy: energyRating,
      mood: 4,
      understanding,
      note: logNote.trim(),
      studiedIso: todayIso(),
      studyType,
      efficiency,
    });

    setLogModalVisible(false);
    Alert.alert(
      'ثبت با موفقیت انجام شد 🎉',
      `گزارش ${formatMinutes(duration)} مطالعه درس «${selectedCourse}» با بازدهی ${faNumber(efficiency)}٪ در کارنامه شما ثبت شد.`,
      [
        { text: 'مشاهده کارنامه', onPress: () => router.push('/(tabs)/reports') },
        { text: 'عالی', style: 'default' },
      ],
    );
  }

  const activeColor = stage === 'wall_staring' ? colors.indigo : courseColor(selectedCourse, colors.primary);

  return (
    <Screen contentStyle={{ paddingBottom: 60 }}>
      <Header
        title="تایمر فوق‌حرفه‌ای دوگانه"
        subtitle={stage === 'wall_staring' ? '🧘‍♂️ مرحله اول: تکنیک رو به دیوار' : '📚 مرحله دوم: مطالعه عمیق'}
      />

      {/* Stage Badge & Selector */}
      <View style={{ flexDirection: 'row-reverse', gap: 8, marginBottom: 12 }}>
        <Pressable
          onPress={() => {
            if (!running) {
              setStage('wall_staring');
              setRemainingSeconds(wallMinutes * 60);
            }
          }}
          style={{
            flex: 1,
            flexDirection: 'row-reverse',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 10,
            borderRadius: 16,
            backgroundColor: stage === 'wall_staring' ? colors.indigoSoft : colors.surface,
            borderWidth: 1.5,
            borderColor: stage === 'wall_staring' ? colors.indigo : colors.border,
          }}>
          <Icon android="self_improvement" ios="figure.mind.and.body" color={stage === 'wall_staring' ? colors.indigo : colors.mutedText} size={20} />
          <RtlText style={{ fontSize: 11, fontWeight: '900', color: stage === 'wall_staring' ? colors.indigo : colors.secondaryText }}>
            ۱. رو به دیوار ({faNumber(wallMinutes)}دقیقه)
          </RtlText>
        </Pressable>

        <Pressable
          onPress={() => {
            if (!running) {
              setStage('study');
              setRemainingSeconds(studyMinutes * 60);
            }
          }}
          style={{
            flex: 1,
            flexDirection: 'row-reverse',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 10,
            borderRadius: 16,
            backgroundColor: stage === 'study' ? `${activeColor}15` : colors.surface,
            borderWidth: 1.5,
            borderColor: stage === 'study' ? activeColor : colors.border,
          }}>
          <Icon android="psychology" ios="book.fill" color={stage === 'study' ? activeColor : colors.mutedText} size={20} />
          <RtlText style={{ fontSize: 11, fontWeight: '900', color: stage === 'study' ? activeColor : colors.secondaryText }}>
            ۲. مطالعه عمیق ({faNumber(studyMinutes)}دقیقه)
          </RtlText>
        </Pressable>
      </View>

      {/* Main Timer Display Card */}
      <Card style={{ alignItems: 'center', paddingVertical: 26, gap: 16, overflow: 'hidden' }}>
        <View
          style={{
            position: 'absolute',
            width: 220,
            height: 220,
            borderRadius: 110,
            backgroundColor: `${activeColor}12`,
            top: -70,
            right: -60,
          }}
        />

        <View style={{ alignItems: 'center', gap: 4 }}>
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: 12,
              backgroundColor: stage === 'wall_staring' ? colors.indigoSoft : colors.primarySoft,
            }}>
            <RtlText style={{ color: stage === 'wall_staring' ? colors.indigo : activeColor, fontWeight: '900', fontSize: 12 }}>
              {stage === 'wall_staring' ? '🧘‍♂️ تنظیم مدار توجه و دوپامین' : `📚 درس فعال: ${selectedCourse}`}
            </RtlText>
          </View>
          <RtlText numberOfLines={1} style={{ textAlign: 'center', fontWeight: '900', fontSize: 16 }}>
            {stage === 'wall_staring' ? 'چشمان خود را روی دیوار یا نقطه روبرو متمرکز کنید' : topicTitle}
          </RtlText>
        </View>

        {/* Circular Progress Ring */}
        <View style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}>
          <ProgressRing
            value={progressRatio}
            size={220}
            color={running ? activeColor : colors.mutedText}
          />
          <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', gap: 6 }}>
            <RtlText
              style={{
                fontSize: 42,
                fontWeight: '900',
                fontVariant: ['tabular-nums'],
                writingDirection: 'ltr',
                color: colors.text,
              }}>
              {timeLabel}
            </RtlText>
            <RtlText style={{ color: colors.secondaryText, fontSize: 12, fontWeight: '800' }}>
              {running ? (stage === 'wall_staring' ? 'تنظیم نگاه و ذهن...' : 'تمرکز عمیق...') : 'آماده استارت'}
            </RtlText>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
          <Pressable
            onPress={handleReset}
            style={{
              width: 52,
              height: 52,
              borderRadius: 18,
              backgroundColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon android="restart_alt" ios="arrow.counterclockwise" color={colors.secondaryText} size={25} />
          </Pressable>

          <Pressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
              setRunning((v) => !v);
            }}
            style={{
              width: 80,
              height: 80,
              borderRadius: 28,
              backgroundColor: running ? colors.orange : activeColor,
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 4,
            }}>
            <Icon
              android={running ? 'pause' : 'play_arrow'}
              ios={running ? 'pause.fill' : 'play.fill'}
              color="#FFFFFF"
              size={38}
            />
          </Pressable>

          {stage === 'wall_staring' ? (
            <Pressable
              onPress={handleSkipToStudy}
              style={{
                width: 52,
                height: 52,
                borderRadius: 18,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon android="skip_next" ios="forward.fill" color={colors.primary} size={25} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setLogModalVisible(true)}
              style={{
                width: 52,
                height: 52,
                borderRadius: 18,
                backgroundColor: colors.tealSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon android="check_circle" ios="checkmark.circle.fill" color={colors.teal} size={26} />
            </Pressable>
          )}
        </View>

        {/* Screen On Toggle & Distraction Counter */}
        <View style={{ flexDirection: 'row-reverse', gap: 10, width: '100%', paddingTop: 4 }}>
          <Pressable
            onPress={() => setKeepAwake((v) => !v)}
            style={{
              flex: 1,
              flexDirection: 'row-reverse',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 8,
              borderRadius: 12,
              backgroundColor: keepAwake ? colors.tealSoft : colors.background,
            }}>
            <Icon android="light_mode" ios="sun.max.fill" color={keepAwake ? colors.teal : colors.mutedText} size={17} />
            <RtlText style={{ fontSize: 10, fontWeight: '800', color: keepAwake ? colors.teal : colors.secondaryText }}>
              صفحه روشن: {keepAwake ? 'فعال' : 'خاموش'}
            </RtlText>
          </Pressable>

          <View
            style={{
              flex: 1,
              flexDirection: 'row-reverse',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 8,
              borderRadius: 12,
              backgroundColor: distractions > 0 ? colors.orangeSoft : colors.background,
            }}>
            <Icon android="phonelink_lock" ios="iphone.slash" color={distractions > 0 ? colors.orange : colors.teal} size={17} />
            <RtlText style={{ fontSize: 10, fontWeight: '800', color: distractions > 0 ? colors.orange : colors.secondaryText }}>
              حواس‌پرتی: {faNumber(distractions)} بار
            </RtlText>
          </View>
        </View>
      </Card>

      {/* Stage Settings / Presets */}
      <Card style={{ gap: 12 }}>
        <SectionTitle title="تنظیم دلخواه دقایق تایمرها" />
        
        {/* Wall-staring presets */}
        <View style={{ gap: 6 }}>
          <RtlText style={{ fontSize: 11, fontWeight: '800', color: colors.secondaryText }}>
            مدت زمان تکنیک رو به دیوار (آماده‌سازی ذهن):
          </RtlText>
          <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
            {WALL_PRESETS.map((w) => (
              <Pressable
                key={w}
                onPress={() => {
                  if (!running) {
                    setWallMinutes(w);
                    if (stage === 'wall_staring') setRemainingSeconds(w * 60);
                  }
                }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 12,
                  alignItems: 'center',
                  backgroundColor: wallMinutes === w ? colors.indigo : colors.background,
                }}>
                <RtlText style={{ color: wallMinutes === w ? '#FFFFFF' : colors.secondaryText, fontWeight: '900', fontSize: 11 }}>
                  {faNumber(w)} دقیقه
                </RtlText>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Deep study presets */}
        <View style={{ gap: 6, paddingTop: 6 }}>
          <RtlText style={{ fontSize: 11, fontWeight: '800', color: colors.secondaryText }}>
            مدت زمان مطالعه عمیق:
          </RtlText>
          <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
            {STUDY_PRESETS.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  if (!running) {
                    setStudyMinutes(s);
                    if (stage === 'study') setRemainingSeconds(s * 60);
                  }
                }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 12,
                  alignItems: 'center',
                  backgroundColor: studyMinutes === s ? colors.primary : colors.background,
                }}>
                <RtlText style={{ color: studyMinutes === s ? '#FFFFFF' : colors.secondaryText, fontWeight: '900', fontSize: 11 }}>
                  {faNumber(s)} د
                </RtlText>
              </Pressable>
            ))}
          </View>
        </View>
      </Card>

      {/* Course Selection */}
      <Card style={{ gap: 10 }}>
        <SectionTitle title="انتخاب درس جهت ثبت گزارش نهایی" />
        <RtlText style={{ fontSize: 11, color: colors.secondaryText }}>
          پس از اتمام زمان سنج، گزارش جلسه به صورت خودکار به پایگاه این درس اضافه خواهد شد:
        </RtlText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row-reverse', gap: 8, paddingVertical: 4 }}>
          {seedData.courses.map((c) => {
            const isSelected = selectedCourse === c.name;
            const cColor = courseColor(c.name, colors.primary);
            return (
              <Pressable
                key={c.name}
                onPress={() => handleCourseSelect(c.name)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: 13,
                  backgroundColor: isSelected ? cColor : colors.background,
                  borderWidth: 1,
                  borderColor: isSelected ? cColor : colors.border,
                }}>
                <RtlText style={{ color: isSelected ? '#FFFFFF' : colors.secondaryText, fontWeight: '900', fontSize: 11 }}>
                  {c.name}
                </RtlText>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      {/* Ambient Sound Options */}
      <Card style={{ gap: 10 }}>
        <RtlText style={{ color: colors.secondaryText, fontSize: 12, fontWeight: '800' }}>
          صدای محیطی آرام‌بخش (پخش اختصاصی حین مطالعه عمیق)
        </RtlText>
        <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
          {AMBIENT_OPTIONS.map((opt) => {
            const selected = ambient === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setAmbient(opt.key)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 12,
                  alignItems: 'center',
                  gap: 3,
                  backgroundColor: selected ? colors.primarySoft : colors.background,
                  borderWidth: 1,
                  borderColor: selected ? colors.primary : colors.border,
                }}>
                <Icon
                  android={opt.icon as never}
                  ios="speaker.wave.2.fill"
                  color={selected ? colors.primary : colors.mutedText}
                  size={18}
                />
                <RtlText style={{ fontSize: 10, fontWeight: '800', color: selected ? colors.primary : colors.secondaryText }}>
                  {opt.label}
                </RtlText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Log Modal (Prompted after timer finishes or on manual finish) */}
      <Modal visible={logModalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 20,
              gap: 14,
              maxHeight: '90%',
            }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <RtlText style={{ fontWeight: '900', fontSize: 17 }}>ثبت هوشمند نتیجه جلسه</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {selectedCourse} • {faNumber(studyMinutes)} دقیقه مطالعه
                </RtlText>
              </View>
              <Pressable onPress={() => setLogModalVisible(false)}>
                <Icon android="close" ios="xmark" color={colors.text} size={24} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 20 }}>
              {/* Study Type Selection */}
              <View style={{ gap: 6 }}>
                <RtlText style={{ fontSize: 12, fontWeight: '800' }}>نوع فعالیت انجام‌شده:</RtlText>
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                  {STUDY_TYPES.map((t) => (
                    <Pressable
                      key={t.key}
                      onPress={() => setStudyType(t.key)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 11,
                        backgroundColor: studyType === t.key ? colors.primary : colors.background,
                        borderWidth: 1,
                        borderColor: studyType === t.key ? colors.primary : colors.border,
                      }}>
                      <RtlText style={{ color: studyType === t.key ? '#FFFFFF' : colors.secondaryText, fontSize: 11, fontWeight: '800' }}>
                        {t.label}
                      </RtlText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Understanding Slider / Chips */}
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                  <RtlText style={{ fontSize: 12, fontWeight: '800' }}>میزان فهم و تسلط مفهومی:</RtlText>
                  <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 13 }}>
                    {faNumber(understanding)} از ۱۰
                  </RtlText>
                </View>
                <View style={{ flexDirection: 'row-reverse', gap: 4 }}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <Pressable
                      key={num}
                      onPress={() => setUnderstanding(num)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 8,
                        alignItems: 'center',
                        backgroundColor: understanding === num ? colors.primary : colors.background,
                        borderWidth: 1,
                        borderColor: understanding === num ? colors.primary : colors.border,
                      }}>
                      <RtlText style={{ color: understanding === num ? '#FFFFFF' : colors.secondaryText, fontWeight: '900', fontSize: 11 }}>
                        {faNumber(num)}
                      </RtlText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Focus & Energy Ratings */}
              <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
                <View style={{ flex: 1, gap: 5 }}>
                  <RtlText style={{ fontSize: 12, fontWeight: '800' }}>کیفیت تمرکز ذهنی:</RtlText>
                  <Rating value={focusRating} onChange={setFocusRating} max={5} />
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  <RtlText style={{ fontSize: 12, fontWeight: '800' }}>سطح انرژی بدن:</RtlText>
                  <Rating value={energyRating} onChange={setEnergyRating} max={5} />
                </View>
              </View>

              {/* Optional Counts: Tests & Pages */}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <View style={{ flex: 1, gap: 5 }}>
                  <RtlText style={{ fontSize: 11, fontWeight: '800', color: colors.secondaryText }}>تعداد تست حل‌شده:</RtlText>
                  <TextInput
                    value={testsCount}
                    onChangeText={setTestsCount}
                    keyboardType="numeric"
                    placeholder="۰"
                    placeholderTextColor={colors.mutedText}
                    style={{
                      backgroundColor: colors.background,
                      borderRadius: 12,
                      padding: 10,
                      textAlign: 'center',
                      color: colors.text,
                      fontFamily: 'Vazirmatn-Regular',
                    }}
                  />
                </View>

                <View style={{ flex: 1, gap: 5 }}>
                  <RtlText style={{ fontSize: 11, fontWeight: '800', color: colors.secondaryText }}>تعداد صفحه خوانده‌شده:</RtlText>
                  <TextInput
                    value={pagesCount}
                    onChangeText={setPagesCount}
                    keyboardType="numeric"
                    placeholder="۰"
                    placeholderTextColor={colors.mutedText}
                    style={{
                      backgroundColor: colors.background,
                      borderRadius: 12,
                      padding: 10,
                      textAlign: 'center',
                      color: colors.text,
                      fontFamily: 'Vazirmatn-Regular',
                    }}
                  />
                </View>
              </View>

              {/* Notes */}
              <View style={{ gap: 5 }}>
                <RtlText style={{ fontSize: 11, fontWeight: '800', color: colors.secondaryText }}>یادداشت کوتاه (اختیاری):</RtlText>
                <TextInput
                  value={logNote}
                  onChangeText={setLogNote}
                  placeholder="نکته مهم، صفحه تست، یا احساس بعد از این پارت..."
                  placeholderTextColor={colors.mutedText}
                  style={{
                    backgroundColor: colors.background,
                    borderRadius: 12,
                    padding: 10,
                    textAlign: 'right',
                    writingDirection: 'rtl',
                    color: colors.text,
                    fontFamily: 'Vazirmatn-Regular',
                  }}
                />
              </View>

              <PrimaryButton
                title="ثبت قطعی در کارنامه و ذخیره"
                onPress={() => void handleSaveQuickLog()}
                icon={<Icon android="save" ios="checkmark.circle.fill" color="#FFFFFF" size={22} />}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
