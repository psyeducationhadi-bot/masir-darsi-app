import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SegmentedControl } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber } from '@/lib/format';
import { generateWrongQuestionsPdf } from '@/lib/pdf-reports';
import { copyMediaToPermanentStore } from '@/lib/storage';
import type { TestError } from '@/types/app';

const ERROR_TYPES = ['بی‌دقتی در سوال', 'ضعف مفهومی', 'فراموشی نکته', 'خطای محاسباتی', 'تله تستی'];

function ErrorAudioButton({ uri }: { uri: string }) {
  const { colors } = useAppTheme();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  return (
    <Pressable
      onPress={() => {
        if (status.playing) {
          player.pause();
        } else {
          if (status.currentTime >= (status.duration || 0) - 0.1) {
            player.seekTo(0);
          }
          player.play();
        }
      }}
      style={{
        flexDirection: 'row-reverse',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.primarySoft,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 11,
        alignSelf: 'flex-end',
      }}>
      <Icon android={status.playing ? 'pause_circle' : 'play_circle'} ios={status.playing ? 'pause.circle.fill' : 'play.circle.fill'} color={colors.primary} size={20} />
      <RtlText style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
        {status.playing ? 'توقف ویس نکته' : 'پخش یادداشت صوتی'}
      </RtlText>
    </Pressable>
  );
}

export default function ErrorsScreen() {
  const { state, addTestError, updateTestErrorStatus, markErrorQuizResult } = useAppState();
  const { colors } = useAppTheme();
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [zoomImageUri, setZoomImageUri] = useState<string | null>(null);

  // New error form
  const [course, setCourse] = useState(seedData.courses[0].name);
  const [topic, setTopic] = useState('');
  const [questionNumber, setQuestionNumber] = useState('');
  const [errorType, setErrorType] = useState(ERROR_TYPES[0]);
  const [rootCause, setRootCause] = useState('');
  const [correction, setCorrection] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>(undefined);
  const [audioUri, setAudioUri] = useState<string | undefined>(undefined);

  // Audio recorder
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  // Quizzer modal
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizReveal, setQuizReveal] = useState(false);

  const unresolvedErrors = useMemo(
    () => state.testErrors.filter((e) => e.status !== 'رفع‌شده'),
    [state.testErrors],
  );

  const filteredErrors = state.testErrors.filter((e) => {
    if (filter === 'open') return e.status === 'باز' || e.status === 'در حال اصلاح';
    if (filter === 'resolved') return e.status === 'رفع‌شده';
    return true;
  });

  const currentQuizItem = unresolvedErrors[quizIndex] ?? unresolvedErrors[0] ?? null;

  async function pickImage(fromCamera: boolean) {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('مجوز دوربین', 'لطفاً دسترسی دوربین را برای عکاسی از سوال فعال کنید.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({ quality: 0.75, allowsEditing: true });
        if (!res.canceled && res.assets[0]?.uri) {
          const permUri = await copyMediaToPermanentStore(res.assets[0].uri, 'image');
          setImageUri(permUri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('مجوز گالری', 'لطفاً دسترسی گالری را فعال کنید.');
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.75, allowsEditing: true });
        if (!res.canceled && res.assets[0]?.uri) {
          const permUri = await copyMediaToPermanentStore(res.assets[0].uri, 'image');
          setImageUri(permUri);
        }
      }
    } catch {
      Alert.alert('خطا', 'دریافت تصویر انجام نشد.');
    }
  }

  async function toggleRecordAudio() {
    try {
      if (recorderState.isRecording) {
        await recorder.stop();
        if (recorder.uri) {
          const permanent = await copyMediaToPermanentStore(recorder.uri, 'audio');
          setAudioUri(permanent);
        }
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      } else {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('مجوز میکروفون', 'برای ضبط یادداشت صوتی روی تست، اجازه دسترسی به میکروفون لازم است.');
          return;
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      }
    } catch {
      Alert.alert('خطا', 'ضبط صدا با مشکل مواجه شد.');
    }
  }

  async function handleExportPdf() {
    if (state.testErrors.length === 0) {
      Alert.alert('فهرست خالی', 'هیچ خطایی برای چاپ ثبت نشده است.');
      return;
    }
    setExporting(true);
    try {
      const res = await generateWrongQuestionsPdf({
        settings: state.settings,
        testErrors: state.testErrors,
      });
      if (res) {
        Alert.alert('موفق', 'فایل PDF دفترچه خطاها با موفقیت تولید شد.');
      }
    } catch {
      Alert.alert('خطا', 'مشکلی در تولید فایل PDF رخ داد.');
    } finally {
      setExporting(false);
    }
  }

  async function handleAddError() {
    if (!topic.trim()) {
      Alert.alert('خطا', 'لطفاً نام مبحث را وارد کنید.');
      return;
    }
    await addTestError({
      course,
      topic: topic.trim(),
      questionNumber: questionNumber.trim() || '۱',
      errorType,
      importance: 5,
      rootCause: rootCause.trim(),
      correction: correction.trim(),
      status: 'باز',
      imageUri,
      audioUri,
    });
    setModalVisible(false);
    setTopic('');
    setQuestionNumber('');
    setRootCause('');
    setCorrection('');
    setImageUri(undefined);
    setAudioUri(undefined);
    Alert.alert('ثبت شد', 'خطای جدید همراه با پیوست‌ها با موفقیت ذخیره شد.');
  }

  async function handleQuizAnswer(passed: boolean) {
    if (!currentQuizItem) return;
    await markErrorQuizResult(currentQuizItem.id, passed);
    setQuizReveal(false);
    setQuizIndex((prev) => (prev + 1 >= unresolvedErrors.length ? 0 : prev));
  }

  return (
    <Screen>
      <Header
        title="دفتر خطای تست"
        subtitle={`${faNumber(state.testErrors.length)} خطای ثبت‌شده • عکس، ویس و کوییز مرور`}
      />

      <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            title="ثبت خطای جدید"
            icon={<Icon android="add" ios="plus" color="#FFFFFF" size={20} />}
            onPress={() => setModalVisible(true)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            secondary
            title={exporting ? 'در حال خروجی...' : 'خروجی PDF چاپ'}
            icon={<Icon android="picture_as_pdf" ios="doc.text" color={colors.primary} size={20} />}
            onPress={() => void handleExportPdf()}
          />
        </View>
      </View>

      {unresolvedErrors.length > 0 ? (
        <PrimaryButton
          secondary
          title={`کوییز هوشمند مرور خطاها (${faNumber(unresolvedErrors.length)} سوال معلق)`}
          icon={<Icon android="quiz" ios="questionmark.circle.fill" color={colors.orange} size={20} />}
          onPress={() => {
            setQuizIndex(0);
            setQuizReveal(false);
            setQuizOpen(true);
          }}
        />
      ) : null}

      <SegmentedControl
        value={filter}
        onChange={(v) => setFilter(v as 'all' | 'open' | 'resolved')}
        items={[
          { key: 'all', label: `همه (${faNumber(state.testErrors.length)})` },
          { key: 'open', label: `معلق (${faNumber(unresolvedErrors.length)})` },
          { key: 'resolved', label: `رفع‌شده (${faNumber(state.testErrors.filter((e) => e.status === 'رفع‌شده').length)})` },
        ]}
      />

      {filteredErrors.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 36, gap: 10 }}>
          <Icon android="task_alt" ios="checkmark.seal.fill" color={colors.teal} size={44} />
          <RtlText style={{ fontWeight: '900', fontSize: 17 }}>موردی در این بخش نیست</RtlText>
          <RtlText style={{ color: colors.secondaryText, textAlign: 'center', lineHeight: 23 }}>
            با دکمه «ثبت خطای جدید» سوالات نکته‌دار همراه با عکس سوال و یادداشت صوتی ثبت کنید.
          </RtlText>
        </Card>
      ) : (
        filteredErrors.map((item) => {
          const isResolved = item.status === 'رفع‌شده';
          return (
            <Card key={item.id} style={{ borderRightWidth: 4, borderRightColor: isResolved ? colors.teal : colors.red, gap: 10 }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <RtlText style={{ fontWeight: '900', fontSize: 15 }}>{item.course}</RtlText>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>{item.topic} • سؤال {faNumber(item.questionNumber)}</RtlText>
                </View>
                <Pressable
                  onPress={() => {
                    const nextStatus: TestError['status'] =
                      item.status === 'باز' ? 'در حال اصلاح' : item.status === 'در حال اصلاح' ? 'رفع‌شده' : 'باز';
                    void updateTestErrorStatus(item.id, nextStatus);
                  }}
                  style={{
                    backgroundColor: isResolved ? colors.tealSoft : colors.orangeSoft,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                  }}>
                  <RtlText style={{ color: isResolved ? colors.teal : colors.orange, fontWeight: '800', fontSize: 11 }}>
                    {item.status} (تغییر)
                  </RtlText>
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                <View style={{ backgroundColor: colors.background, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 10, fontWeight: '800' }}>نوع: {item.errorType}</RtlText>
                </View>
                {(item.quizPassCount ?? 0) > 0 ? (
                  <View style={{ backgroundColor: colors.tealSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                    <RtlText style={{ color: colors.teal, fontSize: 10, fontWeight: '800' }}>
                      تایید کوییز: {faNumber(item.quizPassCount ?? 0)} از ۲
                    </RtlText>
                  </View>
                ) : null}
              </View>

              {item.imageUri ? (
                <Pressable onPress={() => setZoomImageUri(item.imageUri ?? null)}>
                  <Image
                    source={{ uri: item.imageUri }}
                    style={{ width: '100%', height: 150, borderRadius: 14, backgroundColor: colors.background }}
                    contentFit="cover"
                  />
                </Pressable>
              ) : null}

              {item.audioUri ? <ErrorAudioButton uri={item.audioUri} /> : null}

              {item.rootCause ? (
                <RtlText selectable style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 20 }}>
                  <RtlText style={{ fontWeight: '900', color: colors.text }}>علت خطا: </RtlText>
                  {item.rootCause}
                </RtlText>
              ) : null}

              {item.correction ? (
                <View style={{ backgroundColor: colors.background, padding: 10, borderRadius: 12 }}>
                  <RtlText selectable style={{ color: colors.text, fontSize: 12, lineHeight: 21, fontWeight: '700' }}>
                    💡 نکته اصلاحی: {item.correction}
                  </RtlText>
                </View>
              ) : null}
            </Card>
          );
        })
      )}

      {/* Modal Add Error */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 12, maxHeight: '90%' }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <RtlText style={{ fontWeight: '900', fontSize: 18 }}>ثبت تست خطادار جدید</RtlText>
              <Pressable onPress={() => setModalVisible(false)}>
                <Icon android="close" ios="xmark" color={colors.text} size={24} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 11, paddingBottom: 16 }}>
              <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>انتخاب درس</RtlText>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                {seedData.courses.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setCourse(c.name)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: course === c.name ? colors.primary : colors.background,
                    }}>
                    <RtlText style={{ color: course === c.name ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '800' }}>{c.shortName}</RtlText>
                  </Pressable>
                ))}
              </View>

              <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>نوع خطا</RtlText>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                {ERROR_TYPES.map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setErrorType(t)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: errorType === t ? colors.orangeSoft : colors.background,
                      borderWidth: 1,
                      borderColor: errorType === t ? colors.orange : colors.border,
                    }}>
                    <RtlText style={{ color: errorType === t ? colors.orange : colors.secondaryText, fontSize: 11, fontWeight: '800' }}>{t}</RtlText>
                  </Pressable>
                ))}
              </View>

              <TextInput
                value={topic}
                onChangeText={setTopic}
                placeholder="نام مبحث (مثلاً: نظریه پیاژه)"
                placeholderTextColor={colors.mutedText}
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
              />

              <TextInput
                value={questionNumber}
                onChangeText={setQuestionNumber}
                placeholder="شماره سوال (مثلاً: ۴۲)"
                keyboardType="number-pad"
                placeholderTextColor={colors.mutedText}
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
              />

              <TextInput
                value={rootCause}
                onChangeText={setRootCause}
                placeholder="علت ریشه‌ای خطا (مثلاً: ندیدن کلمه 'به‌جز' در صورت سوال)"
                placeholderTextColor={colors.mutedText}
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular' }}
              />

              <TextInput
                value={correction}
                onChangeText={setCorrection}
                placeholder="نکته اصلاحی طلایی و راهکار"
                placeholderTextColor={colors.mutedText}
                multiline
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', writingDirection: 'rtl', fontFamily: 'Vazirmatn-Regular', minHeight: 60 }}
              />

              {/* Media attachments row */}
              <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                <Pressable
                  onPress={() => void pickImage(true)}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', gap: 4 }}>
                  <Icon android="photo_camera" ios="camera.fill" color={colors.primary} size={20} />
                  <RtlText style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>عکس دوربین</RtlText>
                </Pressable>
                <Pressable
                  onPress={() => void pickImage(false)}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', gap: 4 }}>
                  <Icon android="photo_library" ios="photo.fill" color={colors.primary} size={20} />
                  <RtlText style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>انتخاب گالری</RtlText>
                </Pressable>
                <Pressable
                  onPress={() => void toggleRecordAudio()}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: recorderState.isRecording ? colors.redSoft : colors.tealSoft,
                    alignItems: 'center',
                    gap: 4,
                  }}>
                  <Icon
                    android={recorderState.isRecording ? 'stop_circle' : 'mic'}
                    ios={recorderState.isRecording ? 'stop.circle.fill' : 'mic.fill'}
                    color={recorderState.isRecording ? colors.red : colors.teal}
                    size={20}
                  />
                  <RtlText style={{ fontSize: 10, fontWeight: '800', color: recorderState.isRecording ? colors.red : colors.teal }}>
                    {recorderState.isRecording ? 'توقف ضبط' : audioUri ? 'ضبط مجدد' : 'ضبط ویس'}
                  </RtlText>
                </Pressable>
              </View>

              {imageUri ? (
                <View style={{ position: 'relative' }}>
                  <Image source={{ uri: imageUri }} style={{ width: '100%', height: 110, borderRadius: 12 }} contentFit="cover" />
                  <Pressable
                    onPress={() => setImageUri(undefined)}
                    style={{ position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 12, padding: 4 }}>
                    <Icon android="close" ios="xmark" color="#FFFFFF" size={16} />
                  </Pressable>
                </View>
              ) : null}

              {audioUri ? (
                <View style={{ backgroundColor: colors.tealSoft, borderRadius: 10, padding: 8, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                  <RtlText style={{ color: colors.teal, fontSize: 11, fontWeight: '800' }}>یادداشت صوتی پیوست شد</RtlText>
                  <Pressable onPress={() => setAudioUri(undefined)}>
                    <Icon android="delete" ios="trash" color={colors.red} size={18} />
                  </Pressable>
                </View>
              ) : null}

              <PrimaryButton title="افزودن به دفترچه" onPress={() => void handleAddError()} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Error Retest Quizzer Modal */}
      <Modal visible={quizOpen} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 18 }}>
          <Card style={{ gap: 14, padding: 20 }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <RtlText style={{ fontWeight: '900', fontSize: 16 }}>کوییز مرور خطاها</RtlText>
              <Pressable onPress={() => setQuizOpen(false)}>
                <Icon android="close" ios="xmark" color={colors.mutedText} size={24} />
              </Pressable>
            </View>

            {currentQuizItem ? (
              <>
                <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                  <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 13 }}>{currentQuizItem.course}</RtlText>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                    سوال {faNumber(quizIndex + 1)} از {faNumber(unresolvedErrors.length)}
                  </RtlText>
                </View>
                <RtlText style={{ fontWeight: '900', fontSize: 16, lineHeight: 26 }}>
                  مبحث: {currentQuizItem.topic} (شماره {faNumber(currentQuizItem.questionNumber)})
                </RtlText>
                {currentQuizItem.imageUri ? (
                  <Image source={{ uri: currentQuizItem.imageUri }} style={{ width: '100%', height: 150, borderRadius: 12 }} contentFit="contain" />
                ) : null}
                {currentQuizItem.rootCause ? (
                  <RtlText style={{ color: colors.secondaryText, fontSize: 12 }}>دام قبلی: {currentQuizItem.rootCause}</RtlText>
                ) : null}

                {!quizReveal ? (
                  <PrimaryButton title="نمایش نکته اصلاحی و پاسخ" onPress={() => setQuizReveal(true)} />
                ) : (
                  <View style={{ gap: 12 }}>
                    <View style={{ backgroundColor: colors.tealSoft, padding: 12, borderRadius: 12 }}>
                      <RtlText style={{ fontWeight: '800', fontSize: 13, lineHeight: 22 }}>
                        💡 {currentQuizItem.correction || 'نکته اصلاحی برای این سوال ثبت نشده است.'}
                      </RtlText>
                    </View>
                    {currentQuizItem.audioUri ? <ErrorAudioButton uri={currentQuizItem.audioUri} /> : null}
                    <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <PrimaryButton
                          secondary
                          title="هنوز اشتباه زدم"
                          onPress={() => void handleQuizAnswer(false)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <PrimaryButton
                          title="بلدم / درست زدم"
                          onPress={() => void handleQuizAnswer(true)}
                        />
                      </View>
                    </View>
                  </View>
                )}
              </>
            ) : (
              <RtlText style={{ textAlign: 'center', fontWeight: '800', color: colors.teal }}>
                همه خطاها با موفقیت رفع شدند!
              </RtlText>
            )}
          </Card>
        </View>
      </Modal>

      {/* Fullscreen Image Zoom Modal */}
      <Modal visible={Boolean(zoomImageUri)} transparent animationType="fade">
        <Pressable
          onPress={() => setZoomImageUri(null)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          {zoomImageUri ? (
            <Image source={{ uri: zoomImageUri }} style={{ width: '100%', height: '80%' }} contentFit="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </Screen>
  );
}
