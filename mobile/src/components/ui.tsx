import type { AndroidSymbol } from 'expo-symbols';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextProps,
  View,
  type ViewProps,
} from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';
import { faNumber } from '@/lib/format';

export function getFontFamilyForWeight(weight?: string | number): string {
  if (weight === '900' || weight === '800' || weight === 'bold') {
    return 'Vazirmatn-Bold';
  }
  if (weight === '700' || weight === '600') {
    return 'Vazirmatn-SemiBold';
  }
  if (weight === '500') {
    return 'Vazirmatn-Medium';
  }
  return 'Vazirmatn-Regular';
}

export function RtlText({ style, ...props }: TextProps) {
  const { colors } = useAppTheme();
  const flat = StyleSheet.flatten(style) || {};
  const fontFamily = flat.fontFamily || getFontFamilyForWeight(flat.fontWeight);

  return (
    <Text
      {...props}
      style={[
        { color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
        style,
        { fontFamily },
      ]}
    />
  );
}

export function Screen({ children, contentStyle }: { children: React.ReactNode; contentStyle?: ViewProps['style'] }) {
  const { colors } = useAppTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 120, gap: 16, maxWidth: 520, width: '100%', alignSelf: 'center' },
        contentStyle,
      ]}>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, ...props }: ViewProps) {
  const { colors } = useAppTheme();
  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 24,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: colors.border,
          padding: 16,
          gap: 12,
          shadowColor: '#000000',
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 5 },
          elevation: 2,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function Icon({
  android,
  ios,
  color,
  size = 24,
}: {
  android: AndroidSymbol;
  ios: SFSymbol;
  color: string;
  size?: number;
}) {
  return <SymbolView name={{ android, ios }} tintColor={color} size={size} />;
}

export function Header({ title, subtitle, icon }: { title: string; subtitle?: string; icon?: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 2 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <RtlText selectable style={{ fontSize: 24, fontWeight: '900', letterSpacing: -0.2 }}>{title}</RtlText>
        {subtitle ? <RtlText selectable style={{ color: colors.secondaryText, fontSize: 13 }}>{subtitle}</RtlText> : null}
      </View>
      {icon}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <RtlText selectable style={{ fontWeight: '800', fontSize: 17 }}>{title}</RtlText>
      {action}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  icon,
  disabled,
  loading,
  secondary,
}: {
  title: string;
  onPress: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
}) {
  const { colors } = useAppTheme();
  const foreground = secondary ? colors.primary : '#FFFFFF';
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 54,
        borderRadius: 18,
        borderCurve: 'continuous',
        backgroundColor: secondary ? colors.primarySoft : colors.primary,
        borderWidth: secondary ? 1 : 0,
        borderColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row-reverse',
        gap: 9,
        elevation: secondary ? 0 : 3,
        opacity: disabled ? 0.45 : pressed ? 0.84 : 1,
      })}>
      {loading ? <ActivityIndicator color={foreground} /> : icon}
      <RtlText style={{ color: foreground, fontWeight: '800', fontSize: 16 }}>{title}</RtlText>
    </Pressable>
  );
}

export function ProgressRing({ value, size = 96, color }: { value: number; size?: number; color?: string }) {
  const { colors } = useAppTheme();
  const bounded = Math.max(0, Math.min(1, value));
  const accent = color ?? colors.primary;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: Math.max(7, Math.round(size * 0.1)),
        borderTopColor: bounded > 0.02 ? accent : colors.track,
        borderRightColor: bounded > 0.25 ? accent : colors.track,
        borderBottomColor: bounded > 0.5 ? accent : colors.track,
        borderLeftColor: bounded > 0.75 ? accent : colors.track,
        padding: 3,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
      }}>
      <View style={{ flex: 1, alignSelf: 'stretch', borderRadius: size / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <RtlText style={{ fontWeight: '900', fontSize: size * 0.2, fontVariant: ['tabular-nums'] }}>{faNumber(Math.round(bounded * 100))}٪</RtlText>
      </View>
    </View>
  );
}

export function Rating({ value, onChange, kind = 'star' }: { value: number; onChange: (value: number) => void; kind?: 'star' | 'energy' | 'mood' }) {
  const { colors } = useAppTheme();
  const symbols = kind === 'star'
    ? { android: 'star' as const, ios: 'star.fill' as const, color: colors.primary }
    : kind === 'energy'
      ? { android: 'bolt' as const, ios: 'bolt.fill' as const, color: colors.blue }
      : { android: 'sentiment_satisfied' as const, ios: 'face.smiling.fill' as const, color: colors.teal };
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
      {[1, 2, 3, 4, 5].map((item) => (
        <Pressable key={item} onPress={() => onChange(item)} hitSlop={8} style={{ opacity: item <= value ? 1 : 0.22 }}>
          <Icon android={symbols.android} ios={symbols.ios} color={symbols.color} size={29} />
        </Pressable>
      ))}
    </View>
  );
}

export function SegmentedControl({
  items,
  value,
  onChange,
}: {
  items: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row-reverse', backgroundColor: colors.surface, padding: 4, borderRadius: 16, borderCurve: 'continuous', gap: 4, borderWidth: 1, borderColor: colors.border }}>
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: selected ? colors.primary : 'transparent' }}>
            <RtlText style={{ color: selected ? '#FFFFFF' : colors.secondaryText, fontSize: 13, fontWeight: '700' }}>{item.label}</RtlText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function NativeBarChart({ values, labels, color }: { values: number[]; labels: string[]; color?: string }) {
  const { colors } = useAppTheme();
  const max = Math.max(1, ...values);
  return (
    <View style={{ height: 190, flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8, paddingTop: 14 }}>
      {values.map((value, index) => (
        <View key={`${labels[index]}-${index}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
          <RtlText style={{ color: colors.secondaryText, fontSize: 10, fontVariant: ['tabular-nums'] }}>{faNumber(value)}</RtlText>
          <View style={{ width: '62%', minWidth: 14, height: Math.max(5, (value / max) * 120), borderRadius: 9, borderCurve: 'continuous', backgroundColor: color ?? colors.primary }} />
          <RtlText numberOfLines={1} style={{ color: colors.mutedText, fontSize: 9, textAlign: 'center' }}>{labels[index]}</RtlText>
        </View>
      ))}
    </View>
  );
}
