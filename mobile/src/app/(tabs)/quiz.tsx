import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  View,
} from 'react-native';

import { Card, Header, Icon, RtlText, Screen } from '@/components/ui';
import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber } from '@/lib/format';
import { type QuizChapter, type QuizQuestion, loadQuizCourse, QUIZ_COURSE_FILES } from '@/lib/quiz-data';

type ScreenView = 'courses' | 'chapters' | 'quiz';

export default function QuizScreen() {
  const params = useLocalSearchParams<{ courseFile?: string; chapterId?: string }>();
  const { colors } = useAppTheme();

  const [selectedFile, setSelectedFile] = useState<string | null>(params.courseFile ?? null);
  const [selectedChapter, setSelectedChapter] = useState<QuizChapter | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answered, setAnswered] = useState<Record<string, number>>({}); // questionId -> selectedIndex
  const [showExplanation, setShowExplanation] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);

  // بارگذاری lazy داده‌های درس انتخابی
  const courseData = useMemo(() => {
    if (!selectedFile) return null;
    return loadQuizCourse(selectedFile);
  }, [selectedFile]);

  // اگر از مرورها با chapterId وارد شدیم، فصل را خودکار باز کن
  const autoChapter = useMemo(() => {
    if (!courseData || !params.chapterId) return null;
    return courseData.chapters.find((ch) => ch.id === params.chapterId) ?? null;
  }, [courseData, params.chapterId]);

  React.useEffect(() => {
    if (autoChapter && !selectedChapter) {
      setSelectedChapter(autoChapter);
    }
  }, [autoChapter, selectedChapter]);

  const questions: QuizQuestion[] = selectedChapter?.questions ?? [];
  const currentQ = questions[currentIndex] ?? null;
  const selectedAnswer = currentQ ? (answered[currentQ.id] ?? null) : null;
  const isCorrect = currentQ ? selectedAnswer === currentQ.correctIndex : false;

  const correctCount = useMemo(() => {
    return questions.filter((q) => answered[q.id] === q.correctIndex).length;
  }, [questions, answered]);

  function handleSelectAnswer(optIdx: number) {
    if (!currentQ || selectedAnswer !== null) return;
    setAnswered((prev) => ({ ...prev, [currentQ.id]: optIdx }));
    setShowExplanation(true);
  }

  function handleNext() {
    setShowExplanation(false);
    if (currentIndex + 1 >= questions.length) {
      setQuizFinished(true);
    } else {
      setCurrentIndex((i) => i + 1);
    }
  }

  function handleRestartChapter() {
    setAnswered({});
    setCurrentIndex(0);
    setShowExplanation(false);
    setQuizFinished(false);
  }

  function handleBackToChapters() {
    setSelectedChapter(null);
    setCurrentIndex(0);
    setAnswered({});
    setShowExplanation(false);
    setQuizFinished(false);
  }

  function handleBackToCourses() {
    setSelectedFile(null);
    setSelectedChapter(null);
    setCurrentIndex(0);
    setAnswered({});
    setShowExplanation(false);
    setQuizFinished(false);
  }

  const optionColors = useCallback(
    (optIdx: number) => {
      if (selectedAnswer === null) return { bg: colors.surface, border: colors.border, text: colors.text };
      if (optIdx === currentQ?.correctIndex) return { bg: '#D1FAE5', border: '#10B981', text: '#065F46' };
      if (optIdx === selectedAnswer) return { bg: '#FEE2E2', border: '#EF4444', text: '#991B1B' };
      return { bg: colors.surface, border: colors.border, text: colors.mutedText };
    },
    [selectedAnswer, currentQ, colors],
  );

  // ============================================================
  // صفحه ۱: انتخاب درس
  // ============================================================
  if (!selectedFile) {
    return (
      <Screen>
        <Header title="🎯 بانک تست فصل‌بندی" subtitle="درس موردنظر را انتخاب کنید" />        {QUIZ_COURSE_FILES.map((course) => (
          <Pressable
            key={course.fileName}
            onPress={() => setSelectedFile(course.fileName)}
            style={({ pressed }) => ({
              backgroundColor: pressed ? colors.primarySoft : colors.surface,
              borderWidth: 1.5,
              borderColor: colors.border,
              borderRadius: 18,
              padding: 18,
              marginBottom: 10,
              flexDirection: 'row-reverse',
              alignItems: 'center',
              gap: 14,
            })}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 14,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon android={course.icon as 'psychology'} ios="book.closed.fill" color={colors.primary} size={24} />
            </View>
            <View style={{ flex: 1 }}>
              <RtlText style={{ fontWeight: '900', fontSize: 15, color: colors.text }}>
                {course.courseName}
              </RtlText>
            </View>
            <Icon android="chevron_left" ios="chevron.left" color={colors.mutedText} size={20} />
          </Pressable>
        ))}
      </Screen>
    );
  }

  // ============================================================
  // صفحه ۲: انتخاب فصل
  // ============================================================
  if (selectedFile && !selectedChapter) {
    if (!courseData) {
      return (
        <Screen>
          <Header title="در حال بارگذاری..." subtitle="" />
          <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 40 }} />
        </Screen>
      );
    }

    return (
      <Screen>
        <Header
          title={courseData.name}
          subtitle={`${faNumber(courseData.chapters.length)} فصل`}
          icon={
            <Pressable onPress={handleBackToCourses} style={{ padding: 8 }}>
              <Icon android="arrow_forward" ios="arrow.right" color={colors.primary} size={22} />
            </Pressable>
          }
        />
        {courseData.chapters.map((chapter) => (
          <Pressable
            key={chapter.id}
            onPress={() => { setSelectedChapter(chapter); setCurrentIndex(0); setAnswered({}); setQuizFinished(false); }}
            style={({ pressed }) => ({
              backgroundColor: pressed ? colors.primarySoft : colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 16,
              padding: 16,
              marginBottom: 8,
              flexDirection: 'row-reverse',
              alignItems: 'center',
              gap: 12,
            })}
          >
            <View style={{ flex: 1 }}>
              <RtlText style={{ fontWeight: '800', fontSize: 14, color: colors.text, lineHeight: 22 }}>
                {chapter.title}
              </RtlText>
              <RtlText style={{ color: colors.secondaryText, fontSize: 11, marginTop: 2 }}>
                {faNumber(chapter.questionCount)} سوال
              </RtlText>
            </View>
            <View
              style={{
                backgroundColor: colors.primarySoft,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <RtlText style={{ color: colors.primary, fontWeight: '900', fontSize: 12 }}>
                {faNumber(chapter.questionCount)} سوال
              </RtlText>
            </View>
          </Pressable>
        ))}
      </Screen>
    );
  }

  // ============================================================
  // صفحه ۳: نمایش نتیجه نهایی فصل
  // ============================================================
  if (quizFinished) {
    const pct = Math.round((correctCount / questions.length) * 100);
    const scoreColor = pct >= 70 ? '#10B981' : pct >= 40 ? '#F59E0B' : '#EF4444';

    return (
      <Screen>
        <Header title="نتیجه آزمون" subtitle={selectedChapter?.title ?? ''}
        icon={
          <Pressable onPress={handleBackToChapters} style={{ padding: 8 }}>
            <Icon android="arrow_forward" ios="arrow.right" color={colors.primary} size={22} />
          </Pressable>
        }
      />
        <Card style={{ alignItems: 'center', paddingVertical: 36, gap: 14 }}>
          <RtlText style={{ fontSize: 60 }}>
            {pct >= 70 ? '🏆' : pct >= 40 ? '📚' : '💪'}
          </RtlText>
          <RtlText style={{ fontWeight: '900', fontSize: 32, color: scoreColor }}>
            {faNumber(pct)}٪
          </RtlText>
          <RtlText style={{ fontSize: 15, color: colors.text, fontWeight: '800' }}>
            {faNumber(correctCount)} صحیح از {faNumber(questions.length)} سوال
          </RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 13, textAlign: 'center' }}>
            {pct >= 70 ? 'عالی! این فصل را خوب بلدید 👏' : pct >= 40 ? 'خوب بود! مرور بیشتری نیاز دارد 📖' : 'نیاز به تمرین بیشتر دارید 💡'}
          </RtlText>
        </Card>

        <Pressable
          onPress={handleRestartChapter}
          style={{ backgroundColor: colors.primary, borderRadius: 18, padding: 16, alignItems: 'center', marginTop: 12 }}
        >
          <RtlText style={{ color: '#FFF', fontWeight: '900', fontSize: 15 }}>🔄 دوباره بزن</RtlText>
        </Pressable>

        <Pressable
          onPress={handleBackToChapters}
          style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16, alignItems: 'center', marginTop: 10 }}
        >
          <RtlText style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>📂 بازگشت به فصل‌ها</RtlText>
        </Pressable>
      </Screen>
    );
  }

  // ============================================================
  // صفحه ۴: نمایش سوال
  // ============================================================
  if (!currentQ) {
    return (
      <Screen>
        <Header title="تست" subtitle=""
        icon={
          <Pressable onPress={handleBackToChapters} style={{ padding: 8 }}>
            <Icon android="arrow_forward" ios="arrow.right" color={colors.primary} size={22} />
          </Pressable>
        }
      />
        <Card style={{ alignItems: 'center', padding: 32 }}>
          <Icon android="inbox" ios="tray" color={colors.mutedText} size={40} />
          <RtlText style={{ color: colors.secondaryText, marginTop: 10 }}>سوالی برای این فصل یافت نشد.</RtlText>
        </Card>
      </Screen>
    );
  }

  const progress = (currentIndex + 1) / questions.length;

  return (
    <Screen contentStyle={{ paddingBottom: 20 }}>
      {/* Header */}
      <Header
        title={selectedChapter?.title ?? 'تست'}
        subtitle={`سوال ${faNumber(currentIndex + 1)} از ${faNumber(questions.length)}`}
        icon={
          <Pressable onPress={handleBackToChapters} style={{ padding: 8 }}>
            <Icon android="arrow_forward" ios="arrow.right" color={colors.primary} size={22} />
          </Pressable>
        }
      />

      {/* Progress Bar */}
      <View style={{ height: 6, backgroundColor: colors.border, borderRadius: 3, marginBottom: 16 }}>
        <View
          style={{
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.primary,
            width: `${progress * 100}%`,
          }}
        />
      </View>

      {/* Question Card */}
      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1, marginBottom: 14 }}>
        <RtlText style={{ fontWeight: '800', fontSize: 15, lineHeight: 26, color: colors.text, textAlign: 'right' }}>
          {currentQ.text}
        </RtlText>
        {typeof currentQ.successRate === 'number' && (
          <RtlText style={{ color: colors.secondaryText, fontSize: 11, marginTop: 6 }}>
            نرخ موفقیت دیگران: {faNumber(currentQ.successRate)}٪
          </RtlText>
        )}
      </Card>

      {/* Options */}
      {currentQ.options.map((option, idx) => {
        const oc = optionColors(idx);
        return (
          <Pressable
            key={idx}
            onPress={() => handleSelectAnswer(idx)}
            disabled={selectedAnswer !== null}
            style={({ pressed }) => ({
              backgroundColor: pressed && selectedAnswer === null ? colors.primarySoft : oc.bg,
              borderWidth: 2,
              borderColor: oc.border,
              borderRadius: 14,
              padding: 14,
              marginBottom: 8,
              flexDirection: 'row-reverse',
              alignItems: 'flex-start',
              gap: 10,
            })}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: oc.border,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 1,
              }}
            >
              <RtlText style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>
                {faNumber(idx + 1)}
              </RtlText>
            </View>
            <RtlText style={{ flex: 1, color: oc.text, fontWeight: '700', fontSize: 14, lineHeight: 22, textAlign: 'right' }}>
              {option}
            </RtlText>
            {selectedAnswer !== null && idx === currentQ.correctIndex && (
              <Icon android="check_circle" ios="checkmark.circle.fill" color="#10B981" size={22} />
            )}
            {selectedAnswer === idx && idx !== currentQ.correctIndex && (
              <Icon android="cancel" ios="xmark.circle.fill" color="#EF4444" size={22} />
            )}
          </Pressable>
        );
      })}

      {/* Explanation */}
      {showExplanation && selectedAnswer !== null && (
        <Card
          style={{
            backgroundColor: isCorrect ? '#D1FAE5' : '#FEF9C3',
            borderColor: isCorrect ? '#10B981' : '#F59E0B',
            borderWidth: 1.5,
            gap: 8,
            marginTop: 4,
          }}
        >
          <RtlText style={{ fontWeight: '900', fontSize: 14, color: isCorrect ? '#065F46' : '#92400E' }}>
            {isCorrect ? '✅ پاسخ درست است!' : '❌ پاسخ نادرست بود'}
          </RtlText>
          <RtlText style={{ color: '#1F2937', fontSize: 13, lineHeight: 22, textAlign: 'right' }}>
            {currentQ.explanation}
          </RtlText>
        </Card>
      )}

      {/* Next Button */}
      {selectedAnswer !== null && (
        <Pressable
          onPress={handleNext}
          style={{
            backgroundColor: colors.primary,
            borderRadius: 18,
            padding: 16,
            alignItems: 'center',
            marginTop: 12,
          }}
        >
          <RtlText style={{ color: '#FFF', fontWeight: '900', fontSize: 15 }}>
            {currentIndex + 1 >= questions.length ? '📊 مشاهده نتیجه' : 'سوال بعدی ⬅️'}
          </RtlText>
        </Pressable>
      )}
    </Screen>
  );
}
