import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';

import { Card, Header, Icon, PrimaryButton, RtlText, Screen, SectionTitle, SegmentedControl } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import seedData from '@/data/seed-data.json';
import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber, todayIso } from '@/lib/format';

export default function FlashcardsScreen() {
  const { state, addFlashcard, reviewFlashcard, deleteFlashcard } = useAppState();
  const { colors } = useAppTheme();
  const today = todayIso();

  const [mode, setMode] = useState<'due' | 'all'>('due');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Add Modal
  const [modalVisible, setModalVisible] = useState(false);
  const [course, setCourse] = useState(seedData.courses[0].name);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [highYield, setHighYield] = useState(true);

  const dueCards = useMemo(
    () => state.flashcards.filter((c) => c.dueIso <= today),
    [state.flashcards, today],
  );

  const activeDeck = useMemo(() => {
    const base = mode === 'due' ? dueCards : state.flashcards;
    if (courseFilter === 'all') return base;
    return base.filter((c) => c.course === courseFilter);
  }, [mode, dueCards, state.flashcards, courseFilter]);

  const activeCard = activeDeck[currentIndex] ?? activeDeck[0] ?? null;

  async function handleRate(quality: 0 | 3 | 4 | 5) {
    if (!activeCard) return;
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore haptic failure
    }
    await reviewFlashcard(activeCard.id, quality);
    setFlipped(false);
    setCurrentIndex((prev) => (prev + 1 >= activeDeck.length ? 0 : prev));
  }

  async function handleAdd() {
    if (!front.trim() || !back.trim()) {
      Alert.alert('فیلد ناقص', 'لطفاً هم متن سوال (روی کارت) و هم پاسخ (پشت کارت) را وارد کنید.');
      return;
    }
    await addFlashcard({
      course,
      front: front.trim(),
      back: back.trim(),
      highYield,
    });
    setModalVisible(false);
    setFront('');
    setBack('');
    Alert.alert('ذخیره شد', 'فلش‌کارت جدید به جعبه مرور لایتنر اضافه شد.');
  }

  return (
    <Screen>
      <Header
        title="بانک فلش‌کارت و نکات فرار"
        subtitle={`${faNumber(dueCards.length)} کارت آماده مرور امروز از مجموع ${faNumber(state.flashcards.length)} کارت`}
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

      <SegmentedControl
        value={mode}
        onChange={(v) => {
          setMode(v as 'due' | 'all');
          setCurrentIndex(0);
          setFlipped(false);
        }}
        items={[
          { key: 'due', label: `سررسید امروز (${faNumber(dueCards.length)})` },
          { key: 'all', label: `همه کارت‌ها (${faNumber(state.flashcards.length)})` },
        ]}
      />

      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
        {[{ id: 'all', name: 'همه دروس', shortName: 'همه' }, ...seedData.courses].map((c) => {
          const selected = courseFilter === (c.id === 'all' ? 'all' : c.name);
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                setCourseFilter(c.id === 'all' ? 'all' : c.name);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 12,
                backgroundColor: selected ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: selected ? colors.primary : colors.border,
              }}>
              <RtlText style={{ color: selected ? '#FFFFFF' : colors.secondaryText, fontSize: 10, fontWeight: '800' }}>
                {c.shortName}
              </RtlText>
            </Pressable>
          );
        })}
      </View>

      {activeCard ? (
        <View style={{ gap: 14 }}>
          <Pressable onPress={() => setFlipped((f) => !f)}>
            <Card
              style={{
                minHeight: 240,
                justifyContent: 'space-between',
                borderWidth: 2,
                borderColor: flipped ? colors.teal : colors.primary,
                backgroundColor: flipped ? colors.tealSoft : colors.surface,
              }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                  <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                    <RtlText style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>
                      {activeCard.course}
                    </RtlText>
                  </View>
                  {activeCard.highYield ? (
                    <View style={{ backgroundColor: colors.orangeSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                      <RtlText style={{ color: colors.orange, fontSize: 10, fontWeight: '900' }}>نکته طلایی</RtlText>
                    </View>
                  ) : null}
                </View>
                <RtlText style={{ color: colors.mutedText, fontSize: 10, fontWeight: '800' }}>
                  {faNumber(currentIndex + 1)} از {faNumber(activeDeck.length)}
                </RtlText>
              </View>

              <View style={{ paddingVertical: 20, gap: 12 }}>
                <RtlText style={{ fontSize: 11, color: flipped ? colors.teal : colors.primary, fontWeight: '900' }}>
                  {flipped ? 'پاسخ و نکته کلیدی:' : 'پرسش / نکته (برای مشاهده پاسخ لمس کنید):'}
                </RtlText>
                <RtlText selectable style={{ fontSize: 16, fontWeight: '800', lineHeight: 27 }}>
                  {flipped ? activeCard.back : activeCard.front}
                </RtlText>
              </View>

              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <RtlText style={{ color: colors.secondaryText, fontSize: 10 }}>
                  تکرار: {faNumber(activeCard.repetitions)} • فاصله فعلی: {faNumber(activeCard.intervalDays)} روز
                </RtlText>
                {!activeCard.isBuiltin ? (
                  <Pressable
                    onPress={() => {
                      Alert.alert('حذف کارت', 'این فلش‌کارت حذف شود؟', [
                        { text: 'لغو', style: 'cancel' },
                        { text: 'حذف', style: 'destructive', onPress: () => void deleteFlashcard(activeCard.id) },
                      ]);
                    }}>
                    <Icon android="delete_outline" ios="trash" color={colors.red} size={19} />
                  </Pressable>
                ) : null}
              </View>
            </Card>
          </Pressable>

          {!flipped ? (
            <PrimaryButton
              title="نمایش پاسخ کارت"
              icon={<Icon android="visibility" ios="eye.fill" color="#FFFFFF" size={20} />}
              onPress={() => setFlipped(true)}
            />
          ) : (
            <Card style={{ gap: 10 }}>
              <RtlText style={{ fontSize: 12, fontWeight: '900', textAlign: 'center' }}>
                تسلط شما روی این نکته چطور بود؟ (الگوریتم تطبیقی SM-2)
              </RtlText>
              <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
                {[
                  { q: 0 as const, label: 'دوباره', sub: '۱ روز', color: colors.red },
                  { q: 3 as const, label: 'سخت', sub: 'کم', color: colors.orange },
                  { q: 4 as const, label: 'متوسط', sub: 'استاندارد', color: colors.primary },
                  { q: 5 as const, label: 'آسان', sub: 'طولانی', color: colors.teal },
                ].map((btn) => (
                  <Pressable
                    key={btn.q}
                    onPress={() => void handleRate(btn.q)}
                    style={{
                      flex: 1,
                      paddingVertical: 11,
                      borderRadius: 13,
                      backgroundColor: `${btn.color}18`,
                      borderWidth: 1,
                      borderColor: `${btn.color}55`,
                      alignItems: 'center',
                      gap: 2,
                    }}>
                    <RtlText style={{ color: btn.color, fontSize: 12, fontWeight: '900' }}>{btn.label}</RtlText>
                    <RtlText style={{ color: colors.secondaryText, fontSize: 9 }}>{btn.sub}</RtlText>
                  </Pressable>
                ))}
              </View>
            </Card>
          )}
        </View>
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: 32, gap: 12, backgroundColor: colors.tealSoft }}>
          <Icon android="verified" ios="checkmark.seal.fill" color={colors.teal} size={44} />
          <RtlText style={{ fontWeight: '900', fontSize: 16, color: colors.teal }}>
            تمامی فلش‌کارت‌های امروز مرور شدند!
          </RtlText>
          <RtlText style={{ color: colors.secondaryText, fontSize: 12, textAlign: 'center' }}>
            می‌توانید حالت نمایش را به «همه کارت‌ها» تغییر دهید یا فلش‌کارت جدیدی بسازید.
          </RtlText>
          <PrimaryButton title="افزودن فلش‌کارت جدید" onPress={() => setModalVisible(true)} />
        </Card>
      )}

      <SectionTitle title="نحوه عملکرد سیستم هوشمند" />
      <Card style={{ gap: 6 }}>
        <RtlText style={{ color: colors.secondaryText, fontSize: 11, lineHeight: 20 }}>
          الگوریتم SM-2 بر اساس پاسخ شما (دوباره، سخت، متوسط، آسان)، فاصله مرور بعدی هر کارت را به‌طور پویا محاسبه می‌کند تا نکات فرار دقیقاً قبل از فراموشی مجدداً نمایش داده شوند.
        </RtlText>
      </Card>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              gap: 12,
            }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <RtlText style={{ fontSize: 16, fontWeight: '900' }}>ساخت فلش‌کارت جدید</RtlText>
              <Pressable onPress={() => setModalVisible(false)}>
                <Icon android="close" ios="xmark" color={colors.mutedText} size={24} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
              {seedData.courses.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setCourse(c.name)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: course === c.name ? colors.primarySoft : colors.background,
                    borderWidth: 1,
                    borderColor: course === c.name ? colors.primary : colors.border,
                  }}>
                  <RtlText style={{ fontSize: 11, fontWeight: '800', color: course === c.name ? colors.primary : colors.text }}>
                    {c.shortName}
                  </RtlText>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={front}
              onChangeText={setFront}
              multiline
              placeholder="روی کارت (سوال، معیار تشخیصی یا مفهوم)..."
              placeholderTextColor={colors.mutedText}
              style={{
                backgroundColor: colors.background,
                borderRadius: 14,
                padding: 12,
                color: colors.text,
                minHeight: 72,
                textAlign: 'right',
                fontFamily: 'Vazirmatn-Regular',
              }}
            />

            <TextInput
              value={back}
              onChangeText={setBack}
              multiline
              placeholder="پشت کارت (پاسخ دقیق و نکته طلایی)..."
              placeholderTextColor={colors.mutedText}
              style={{
                backgroundColor: colors.background,
                borderRadius: 14,
                padding: 12,
                color: colors.text,
                minHeight: 84,
                textAlign: 'right',
                fontFamily: 'Vazirmatn-Regular',
              }}
            />

            <Pressable
              onPress={() => setHighYield((v) => !v)}
              style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
              <Icon
                android={highYield ? 'check_box' : 'check_box_outline_blank'}
                ios={highYield ? 'checkmark.square.fill' : 'square'}
                color={colors.orange}
                size={22}
              />
              <RtlText style={{ fontSize: 12, fontWeight: '800' }}>نشان‌گذاری به عنوان نکته تست‌خیز و فرار</RtlText>
            </Pressable>

            <PrimaryButton title="ذخیره فلش‌کارت" onPress={() => void handleAdd()} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
