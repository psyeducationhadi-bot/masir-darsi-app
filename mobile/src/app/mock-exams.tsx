import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Card, Header, Icon, NativeBarChart, PrimaryButton, RtlText, Screen, SectionTitle } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber, persianLongDate, todayIso } from '@/lib/format';

const EXAM_TYPES = ['آزمون آزمایشی جامع', 'شبیه‌ساز خانگی', 'کنکور سال گذشته'];

export default function MockExamsScreen() {
  const { state, addMockExam, deleteMockExam } = useAppState();
  const { colors } = useAppTheme();

  const [modalVisible, setModalVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState(EXAM_TYPES[0]);
  const [totalPercent, setTotalPercent] = useState('');
  const [taraz, setTaraz] = useState('');
  const [rankEstimate, setRankEstimate] = useState('');
  const [note, setNote] = useState('');
  const [courseScores, setCourseScores] = useState<Record<string, string>>({});

  const sortedExams = useMemo(
    () => [...state.mockExams].sort((a, b) => a.dateIso.localeCompare(b.dateIso)),
    [state.mockExams],
  );

  const summary = useMemo(() => {
    if (sortedExams.length === 0) return { bestTaraz: 0, latestPercent: 0, avgPercent: 0 };
    const bestTaraz = Math.max(...sortedExams.map((e) => e.taraz));
    const latestPercent = sortedExams[sortedExams.length - 1].totalPercent;
    const avgPercent = Math.round(sortedExams.reduce((s, e) => s + e.totalPercent, 0) / sortedExams.length);
    return { bestTaraz, latestPercent, avgPercent };
  }, [sortedExams]);

  async function handleSave() {
    if (!title.trim()) {
      Alert.alert('خطا', 'لطفاً عنوان آزمون را وارد کنید.');
      return;
    }
    const pct = Math.max(0, Math.min(100, Number(totalPercent) || 0));
    const trz = Math.max(0, Number(taraz) || Math.round(5000 + pct * 35));
    const today = todayIso();

    const parsedCourses: Record<string, number> = {};
    for (const c of seedData.courses) {
      const val = Number(courseScores[c.name]);
      if (Number.isFinite(val) && courseScores[c.name]?.trim()) {
        parsedCourses[c.name] = Math.max(-33, Math.min(100, val));
      }
    }

    await addMockExam({
      title: title.trim(),
      dateIso: today,
      persianDate: persianLongDate(today),
      examType,
      totalPercent: pct,
      taraz: trz,
      rankEstimate: rankEstimate.trim() ? Number(rankEstimate) || undefined : undefined,
      coursePercents: parsedCourses,
      note: note.trim(),
    });

    setModalVisible(false);
    setTitle('');
    setTotalPercent('');
    setTaraz('');
    setRankEstimate('');
    setNote('');
    setCourseScores({});
    Alert.alert('ثبت شد', 'کارنامه آزمون جدید با موفقیت در پایگاه داده ذخیره شد.');
  }

  return (
    <Screen>
      <Header
        title="آزمون‌های آزمایشی و ترازسنجی"
        subtitle="ثبت درصدها، تحلیل روند تراز و مقایسه میانگین دروس"
        icon={
          <Pressable
            onPress={() => setModalVisible(true)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon android="add" ios="plus" color="#FFFFFF" size={24} />
          </Pressable>
        }
      />

      <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
        {[
          { label: 'بهترین تراز', value: summary.bestTaraz ? faNumber(summary.bestTaraz) : '—', color: colors.primary },
          { label: 'آخرین درصد', value: sortedExams.length ? `${faNumber(summary.latestPercent)}٪` : '—', color: colors.teal },
          { label: 'میانگین کل', value: sortedExams.length ? `${faNumber(summary.avgPercent)}٪` : '—', color: colors.orange },
        ].map((item) => (
          <Card key={item.label} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 14 }}>
            <RtlText style={{ color: colors.secondaryText, fontSize: 10, fontWeight: '800' }}>{item.label}</RtlText>
            <RtlText style={{ color: item.color, fontSize: 18, fontWeight: '900' }}>{item.value}</RtlText>
          </Card>
        ))}
      </View>

      {sortedExams.length > 0 ? (
        <>
          <SectionTitle title="نمودار روند پیشرفت درصد کل" />
          <Card>
            <NativeBarChart
              labels={sortedExams.map((e, i) => `آزمون ${faNumber(i + 1)}`)}
              values={sortedExams.map((e) => e.totalPercent)}
              color={colors.teal}
            />
          </Card>
        </>
      ) : null}

      <SectionTitle
        title="آرشیو کارنامه‌های ثبت‌شده"
        action={<RtlText style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>{faNumber(sortedExams.length)} آزمون</RtlText>}
      />

      {sortedExams.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
          <Icon android="assignment" ios="doc.text.magnifyingglass" color={colors.primary} size={42} />
          <RtlText style={{ fontWeight: '900', fontSize: 15 }}>هنوز آزمون آزمایشی ثبت نکرده‌اید</RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12, textAlign: 'center', lineHeight: 20 }}>
            با ثبت درصد و تراز هر آزمون آزمایشی یا شبیه‌ساز، نمودار رشد واقعی خودتان را ببینید.
          </RtlText>
          <PrimaryButton title="ثبت اولین کارنامه آزمون" onPress={() => setModalVisible(true)} />
        </Card>
      ) : (
        [...sortedExams].reverse().map((exam) => (
          <Card key={exam.id} style={{ gap: 10, borderRightWidth: 5, borderRightColor: colors.primary }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <RtlText style={{ fontWeight: '900', fontSize: 15 }}>{exam.title}</RtlText>
                <RtlText style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {exam.examType} • {exam.persianDate}
                </RtlText>
              </View>
              <Pressable
                onPress={() => {
                  Alert.alert('حذف کارنامه', 'این کارنامه حذف شود؟', [
                    { text: 'لغو', style: 'cancel' },
                    { text: 'حذف', style: 'destructive', onPress: () => void deleteMockExam(exam.id) },
                  ]);
                }}>
                <Icon android="delete_outline" ios="trash" color={colors.red} size={20} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
              <View style={{ flex: 1, backgroundColor: colors.primarySoft, borderRadius: 12, padding: 10, alignItems: 'center' }}>
                <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>تراز</RtlText>
                <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 16 }}>{faNumber(exam.taraz)}</RtlText>
              </View>
              <View style={{ flex: 1, backgroundColor: colors.tealSoft, borderRadius: 12, padding: 10, alignItems: 'center' }}>
                <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>درصد کل</RtlText>
                <RtlText style={{ color: colors.teal, fontWeight: '900', fontSize: 16 }}>{faNumber(exam.totalPercent)}٪</RtlText>
              </View>
              {exam.rankEstimate ? (
                <View style={{ flex: 1, backgroundColor: colors.orangeSoft, borderRadius: 12, padding: 10, alignItems: 'center' }}>
                  <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>رتبه تخمینی</RtlText>
                  <RtlText style={{ color: colors.orange, fontWeight: '900', fontSize: 16 }}>{faNumber(exam.rankEstimate)}</RtlText>
                </View>
              ) : null}
            </View>

            {Object.keys(exam.coursePercents).length > 0 ? (
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                {Object.entries(exam.coursePercents).map(([cName, val]) => (
                  <View
                    key={cName}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 8,
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}>
                    <RtlText style={{ fontSize: 10, fontWeight: '800' }}>
                      {cName}: {faNumber(val)}٪
                    </RtlText>
                  </View>
                ))}
              </View>
            ) : null}

            {exam.note ? (
              <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 19 }}>{exam.note}</RtlText>
            ) : null}
          </Card>
        ))
      )}

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '88%',
              gap: 12,
            }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <RtlText style={{ fontSize: 16, fontWeight: '900' }}>ثبت کارنامه آزمون جدید</RtlText>
              <Pressable onPress={() => setModalVisible(false)}>
                <Icon android="close" ios="xmark" color={colors.mutedText} size={24} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="عنوان آزمون (مثلاً مرحله ۳ آزمایشی جامع)"
                placeholderTextColor={colors.mutedText}
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'right', fontFamily: 'Vazirmatn-Regular' }}
              />

              <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
                {EXAM_TYPES.map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setExamType(t)}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: examType === t ? colors.primarySoft : colors.background,
                      borderWidth: 1,
                      borderColor: examType === t ? colors.primary : colors.border,
                      alignItems: 'center',
                    }}>
                    <RtlText style={{ fontSize: 10, fontWeight: '800', color: examType === t ? colors.primary : colors.secondaryText }}>{t}</RtlText>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                <TextInput
                  value={totalPercent}
                  onChangeText={setTotalPercent}
                  keyboardType="numeric"
                  placeholder="درصد کل (مثلاً ۶۸)"
                  placeholderTextColor={colors.mutedText}
                  style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'center', fontFamily: 'Vazirmatn-Regular' }}
                />
                <TextInput
                  value={taraz}
                  onChangeText={setTaraz}
                  keyboardType="numeric"
                  placeholder="تراز (مثلاً ۶۸۵۰)"
                  placeholderTextColor={colors.mutedText}
                  style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'center', fontFamily: 'Vazirmatn-Regular' }}
                />
                <TextInput
                  value={rankEstimate}
                  onChangeText={setRankEstimate}
                  keyboardType="numeric"
                  placeholder="رتبه تخمینی"
                  placeholderTextColor={colors.mutedText}
                  style={{ flex: 1, backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, textAlign: 'center', fontFamily: 'Vazirmatn-Regular' }}
                />
              </View>

              <RtlText style={{ fontSize: 12, fontWeight: '900', marginTop: 4 }}>درصد تفکیکی هر درس (اختیاری):</RtlText>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                {seedData.courses.map((c) => (
                  <View key={c.id} style={{ width: '48%', gap: 4 }}>
                    <RtlText style={{ fontSize: 10, color: colors.secondaryText }}>{c.shortName}</RtlText>
                    <TextInput
                      value={courseScores[c.name] ?? ''}
                      onChangeText={(txt) => setCourseScores((prev) => ({ ...prev, [c.name]: txt }))}
                      keyboardType="numeric"
                      placeholder="٪"
                      placeholderTextColor={colors.mutedText}
                      style={{ backgroundColor: colors.background, borderRadius: 10, padding: 9, color: colors.text, textAlign: 'center', fontFamily: 'Vazirmatn-Regular' }}
                    />
                  </View>
                ))}
              </View>

              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                placeholder="تحلیل و نقاط کلیدی این آزمون..."
                placeholderTextColor={colors.mutedText}
                style={{ backgroundColor: colors.background, borderRadius: 12, padding: 12, color: colors.text, minHeight: 68, textAlign: 'right', fontFamily: 'Vazirmatn-Regular' }}
              />

              <PrimaryButton title="ذخیره کارنامه آزمون" onPress={() => void handleSave()} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
