import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

let IntentLauncher: typeof import('expo-intent-launcher') | null = null;
try {
  IntentLauncher = require('expo-intent-launcher');
} catch {
  IntentLauncher = null;
}

// Configure notification behavior when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export const NOTIFICATION_CHANNEL_ID = 'masir-balini-study-channel';

/**
 * Ensures Android 13+ and iOS notification permissions and channels are created.
 */
export async function setupNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
        name: 'یادآورهای روزانه مسیر بالینی',
        description: 'یادآور مطالعه، هشدار مرورهای فاصله‌دار و انگیزه روزانه',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#5632D6',
        enableLights: true,
        enableVibrate: true,
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch {
    return false;
  }
}

/**
 * Schedules daily study and evening review reminders.
 */
export async function scheduleStudyNotifications(options: {
  morningHour?: number;
  morningMinute?: number;
  enableMorning?: boolean;
  enableEvening?: boolean;
  studentName?: string;
}): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  try {
    const granted = await setupNotificationPermissions();
    if (!granted) return false;

    // Cancel existing scheduled notifications
    await Notifications.cancelAllScheduledNotificationsAsync();

    const name = options.studentName || 'دانشجوی پرتلاش';
    const hour = options.morningHour ?? 8;
    const minute = options.morningMinute ?? 30;

    if (options.enableMorning !== false) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `🎯 سلام ${name}، وقت مطالعه امروز فرا رسید!`,
          body: 'پارت‌های اختصاصی امروز در انتظار شماست. با تمرکز شروع کن تا به سقف هدف هفتگی برسی.',
          sound: true,
          badge: 1,
          data: { screen: 'plan' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: NOTIFICATION_CHANNEL_ID,
        },
      });
    }

    if (options.enableEvening !== false) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🌙 ثبت دفترچه مطالعه و مرورهای روزانه',
          body: 'گزارش امروزت رو تکمیل کن؛ ثبت مداوم ساعات و تحلیل خطاها کلید قبولی رتبه برتر است.',
          sound: true,
          data: { screen: 'reports' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 21,
          minute: 30,
          channelId: NOTIFICATION_CHANNEL_ID,
        },
      });
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Fires an instant local notification for immediate verification in settings.
 */
export async function triggerTestNotification(title?: string, body?: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  try {
    const granted = await setupNotificationPermissions();
    if (!granted) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: title || '🔔 اعلان مسیر بالینی پرو فعال است!',
        body: body || 'سیستم نوتیفیکیشن محلی با موفقیت روی دستگاه شما پیکربندی شد.',
        sound: true,
      },
      trigger: null, // immediate
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Schedules a focus timer completion notification even if screen locks or app goes to background.
 */
export async function scheduleFocusTimerNotification(
  secondsFromNow: number,
  courseName: string,
): Promise<string | null> {
  if (Platform.OS === 'web' || secondsFromNow <= 0) return null;
  try {
    const granted = await setupNotificationPermissions();
    if (!granted) return null;

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏱ جلسه تمرکز به پایان رسید!',
        body: `آفرین! زمان مطالعه «${courseName}» کامل شد. گزارش این پارت را ثبت کنید.`,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: { screen: 'focus' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(secondsFromNow)),
        channelId: NOTIFICATION_CHANNEL_ID,
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelScheduledNotification(id: string | null): Promise<void> {
  if (Platform.OS === 'web' || !id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // ignore
  }
}

/**
 * Opens Android Battery Optimization settings so notifications & alarms aren't killed by Xiaomi/Samsung Doze.
 */
export async function openBatteryOptimizationSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (IntentLauncher?.startActivityAsync) {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
      );
      return true;
    }
    await Linking.openSettings();
    return true;
  } catch {
    try {
      await Linking.openSettings();
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Opens Android Exact Alarm settings on Android 12+ devices.
 */
export async function openExactAlarmSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (IntentLauncher?.startActivityAsync) {
      await IntentLauncher.startActivityAsync('android.settings.REQUEST_SCHEDULE_EXACT_ALARM');
      return true;
    }
    await Linking.openSettings();
    return true;
  } catch {
    try {
      await Linking.openSettings();
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Cancels all scheduled local notifications.
 */
export async function cancelAllNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore error
  }
}
