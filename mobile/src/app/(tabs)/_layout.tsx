import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, RtlText } from '@/components/ui';
import { useAppState } from '@/context/app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePlan } from '@/hooks/use-plan';
import { getMissedParts } from '@/lib/missed';

const TAB_ORDER = ['index', 'plan', 'missed', 'reviews', 'quiz', 'courses', 'learning', 'reports', 'settings'];

function tabLabel(name: string) {
  if (name === 'index') return 'خانه';
  if (name === 'plan') return 'برنامه';
  if (name === 'missed') return 'جاافتاده‌ها';
  if (name === 'reviews') return 'مرورها';
  if (name === 'quiz') return 'بانک تست';
  if (name === 'courses') return 'درس‌ها';
  if (name === 'learning') return 'طیف یادگیری';
  if (name === 'reports') return 'گزارش‌ها';
  return 'تنظیمات';
}

function TabIcon({ name, focused, color }: { name: string; focused: boolean; color: string }) {
  if (name === 'index') return <Icon android="home" ios={focused ? 'house.fill' : 'house'} color={color} size={22} />;
  if (name === 'plan') return <Icon android="calendar_month" ios={focused ? 'calendar.circle.fill' : 'calendar'} color={color} size={22} />;
  if (name === 'missed') return <Icon android="event_busy" ios="calendar.badge.exclamationmark" color={color} size={22} />;
  if (name === 'reviews') return <Icon android="autorenew" ios={focused ? 'repeat.circle.fill' : 'repeat.circle'} color={color} size={22} />;
  if (name === 'quiz') return <Icon android="quiz" ios={focused ? 'doc.text.fill' : 'doc.text'} color={color} size={22} />;
  if (name === 'courses') return <Icon android="library_books" ios={focused ? 'books.vertical.fill' : 'books.vertical'} color={color} size={22} />;
  if (name === 'learning') return <Icon android="insights" ios={focused ? 'chart.bar.fill' : 'chart.bar'} color={color} size={22} />;
  if (name === 'reports') return <Icon android="bar_chart" ios={focused ? 'chart.bar.fill' : 'chart.bar'} color={color} size={22} />;
  return <Icon android="settings" ios={focused ? 'gearshape.fill' : 'gearshape'} color={color} size={22} />;
}

function SafeScrollableTabBar({ state, descriptors, navigation, missedCount }: BottomTabBarProps & { missedCount: number }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const routes = TAB_ORDER
    .map((name) => state.routes.find((route) => route.name === name))
    .filter((route): route is NonNullable<typeof route> => Boolean(route));

  return (
    <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 7) }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ minWidth: '100%', flexDirection: 'row-reverse', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingTop: 6 }}>
        {routes.map((route) => {
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;
          const isMissed = route.name === 'missed';
          const activeColor = isMissed ? colors.red : route.name === 'learning' ? colors.teal : colors.primary;
          const color = focused ? activeColor : colors.mutedText;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={descriptors[route.key]?.options.tabBarAccessibilityLabel ?? tabLabel(route.name)}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => ({
                minWidth: 70,
                minHeight: 55,
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: 17,
                backgroundColor: focused ? colors.primarySoft : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                opacity: pressed ? 0.68 : 1,
              })}>
              <View>
                <TabIcon name={route.name} focused={focused} color={color} />
                {isMissed && missedCount > 0 ? (
                  <View style={{ position: 'absolute', right: -10, top: -7, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' }}>
                    <RtlText style={{ color: '#FFFFFF', fontSize: 8, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'] }}>{missedCount > 99 ? '۹۹+' : String(missedCount)}</RtlText>
                  </View>
                ) : null}
              </View>
              <RtlText numberOfLines={1} style={{ color, fontSize: 9, fontWeight: focused ? '900' : '700', textAlign: 'center' }}>{tabLabel(route.name)}</RtlText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function TabsLayout() {
  const { state } = useAppState();
  const { days, today } = usePlan();
  const missedCount = getMissedParts(days, state.studyLogs, today, state.dayDutyMode).length;

  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <SafeScrollableTabBar {...props} missedCount={missedCount} />}>
      <Tabs.Screen name="settings" options={{ title: 'تنظیمات' }} />
      <Tabs.Screen name="reports" options={{ title: 'گزارش‌ها' }} />
      <Tabs.Screen name="learning" options={{ title: 'طیف یادگیری' }} />
      <Tabs.Screen name="courses" options={{ title: 'درس‌ها' }} />
      <Tabs.Screen name="quiz" options={{ title: 'بانک تست' }} />
      <Tabs.Screen name="reviews" options={{ title: 'مرورها' }} />
      <Tabs.Screen name="missed" options={{ title: 'جاافتاده‌ها' }} />
      <Tabs.Screen name="plan" options={{ title: 'برنامه' }} />
      <Tabs.Screen name="index" options={{ title: 'خانه' }} />
    </Tabs>
  );
}
