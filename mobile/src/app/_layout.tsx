import { useFonts } from 'expo-font';
import * as LocalAuthentication from 'expo-local-authentication';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, View } from 'react-native';

import { Icon, PrimaryButton, RtlText } from '@/components/ui';
import { AppStateProvider, useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { scheduleStudyNotifications, setupNotificationPermissions } from '@/lib/notifications';

void SplashScreen.preventAutoHideAsync();
I18nManager.allowRTL(true);

function RootNavigator() {
  const { ready, state } = useAppState();
  const { colors } = useAppTheme();
  const [unlocked, setUnlocked] = useState(false);

  const [fontsLoaded] = useFonts({
    'Vazirmatn-Regular': require('../../assets/fonts/Vazirmatn-Regular.ttf'),
    'Vazirmatn-Medium': require('../../assets/fonts/Vazirmatn-Medium.ttf'),
    'Vazirmatn-SemiBold': require('../../assets/fonts/Vazirmatn-SemiBold.ttf'),
    'Vazirmatn-Bold': require('../../assets/fonts/Vazirmatn-Bold.ttf'),
  });

  const authenticateUser = useCallback(async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) {
        setUnlocked(true);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'احراز هویت برای ورود به مسیر بالینی',
        fallbackLabel: 'استفاده از رمز دستگاه',
        cancelLabel: 'لغو',
      });
      if (res.success) {
        setUnlocked(true);
      }
    } catch {
      setUnlocked(true);
    }
  }, []);

  useEffect(() => {
    if (ready && fontsLoaded) {
      if (!state.settings.biometricLock) {
        setUnlocked(true);
      } else if (!unlocked) {
        void authenticateUser();
      }
    }
  }, [ready, fontsLoaded, state.settings.biometricLock, unlocked, authenticateUser]);

  useEffect(() => {
    async function initNotifications() {
      const granted = await setupNotificationPermissions();
      if (granted && ready && state.settings.notifications) {
        const [h, m] = (state.settings.notificationTime || '08:30').split(':').map(Number);
        void scheduleStudyNotifications({
          morningHour: h,
          morningMinute: m,
          enableMorning: true,
          enableEvening: state.settings.eveningReminder !== false,
          studentName: state.settings.name,
        });
      }
    }
    void initNotifications();
  }, [
    ready,
    state.settings.notifications,
    state.settings.notificationTime,
    state.settings.eveningReminder,
    state.settings.name,
  ]);

  useEffect(() => {
    if (ready && fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [ready, fontsLoaded]);

  if (!ready || !fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (state.settings.biometricLock && !unlocked) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 28,
          gap: 18,
        }}>
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 28,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon android="fingerprint" ios="touchid" color={colors.primary} size={46} />
        </View>
        <RtlText style={{ fontSize: 20, fontWeight: '900', textAlign: 'center' }}>
          قفل امنیتی مسیر بالینی
        </RtlText>
        <RtlText style={{ color: colors.secondaryText, fontSize: 13, textAlign: 'center', lineHeight: 22 }}>
          برای محافظت از گزارش‌های مطالعه و دفتر خطاهای شما، احراز هویت بیومتریک فعال است.
        </RtlText>
        <View style={{ width: '100%', marginTop: 8 }}>
          <PrimaryButton
            title="باز کردن با اثر انگشت / رمز دستگاه"
            icon={<Icon android="lock_open" ios="lock.open.fill" color="#FFFFFF" size={20} />}
            onPress={() => void authenticateUser()}
          />
        </View>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={colors.statusBar} />
      <Stack
        screenOptions={{
          headerTitleAlign: 'center',
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { color: colors.text, fontWeight: '800', fontFamily: 'Vazirmatn-Bold' },
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="study/[dayId]" options={{ title: 'ثبت مطالعه' }} />
        <Stack.Screen name="review/[unitId]" options={{ title: 'ثبت مرور تطبیقی' }} />
        <Stack.Screen name="errors" options={{ title: 'دفتر خطای تست' }} />
        <Stack.Screen name="focus" options={{ title: 'تمرکز عمیق', presentation: 'card' }} />
        <Stack.Screen name="course/[courseId]" options={{ title: 'آمار درس' }} />
        <Stack.Screen name="flashcards" options={{ title: 'فلش‌کارت و نکات فرار' }} />
        <Stack.Screen name="mock-exams" options={{ title: 'آزمون‌های آزمایشی و تراز' }} />
        <Stack.Screen name="copilot" options={{ title: 'دستیار هوشمند بالینی' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AppStateProvider>
      <RootNavigator />
    </AppStateProvider>
  );
}
