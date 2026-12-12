import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, SafeAreaView, Platform,
  StyleProp, ViewStyle, KeyboardTypeOptions,
} from 'react-native';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const hardShadow = (c: string = Colors.borderStrong) =>
  (Platform.OS === 'web' ? { boxShadow: `0 3px 0 0 ${c}` } : {}) as any;

// Parse a typed number: accepts "7.5", "7,5", "1,200"; empty → null; junk → NaN.
export function parseNum(s: string): number | null {
  const t = s.trim().replace(/\s/g, '');
  if (t === '') return null;
  const n = Number(t.replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export function Screen({ title, subtitle, emoji, color, right, children }: {
  title: string; subtitle?: string; emoji?: string; color?: string;
  right?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{emoji ? `${emoji}  ` : ''}{title}</Text>
            {!!subtitle && <Text style={[s.subtitle, color ? { color } : null]}>{subtitle}</Text>}
          </View>
          {right}
        </View>
        {children}
        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, color ? { backgroundColor: color } : null, hardShadow(), style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.sectionTitle} accessibilityRole="header">{children}</Text>
      {right}
    </View>
  );
}

export function Bar({ pct, color, height = 8 }: { pct: number; color: string; height?: number }) {
  const w = Math.round(Math.max(0, Math.min(1, pct)) * 100);
  return (
    <View style={[s.barTrack, { height }]} accessibilityRole="progressbar" aria-valuenow={w} aria-valuemin={0} aria-valuemax={100}>
      <View style={{ width: `${w}%` as any, height: '100%', backgroundColor: color, borderRadius: 3 }} />
    </View>
  );
}

export function Btn({ label, onPress, color = Colors.ember, small, disabled, ghost, accessibilityLabel }: {
  label: string; onPress: () => void; color?: string; small?: boolean; disabled?: boolean; ghost?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      aria-disabled={!!disabled}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        s.btn, small && s.btnSmall,
        ghost ? { backgroundColor: 'transparent', borderColor: Colors.border } : { backgroundColor: color },
        disabled && { opacity: 0.4 },
        !ghost && !disabled ? hardShadow() : null,
      ]}
    >
      <Text style={[s.btnText, small && { fontSize: 11 }, ghost && { color: Colors.textDim }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Chip({ label, active, onPress, color = Colors.ember }: { label: string; active: boolean; onPress: () => void; color?: string }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      aria-selected={active}
      onPress={onPress}
      activeOpacity={0.8}
      style={[s.chip, active && { backgroundColor: color, borderColor: Colors.borderStrong }]}
    >
      <Text style={[s.chipText, active && { color: Colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Field({ label, value, onChangeText, placeholder, numeric, suffix, multiline, maxLength, onSubmit }: {
  label: string; value: string; onChangeText: (s: string) => void; placeholder?: string;
  numeric?: boolean; suffix?: string; multiline?: boolean; maxLength?: number; onSubmit?: () => void;
}) {
  const kb: KeyboardTypeOptions = numeric ? 'decimal-pad' : 'default';
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={s.inputRow}>
        <TextInput
          style={[s.input, multiline && { minHeight: 64, textAlignVertical: 'top' }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          keyboardType={kb}
          inputMode={numeric ? 'decimal' : undefined}
          accessibilityLabel={label}
          multiline={multiline}
          maxLength={maxLength}
          onSubmitEditing={onSubmit}
          returnKeyType={onSubmit ? 'done' : undefined}
          autoCorrect={false}
        />
        {!!suffix && <Text style={s.suffix}>{suffix}</Text>}
      </View>
    </View>
  );
}

// − value + control for quick adjustments (water glasses, sleep hours …)
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, unit = '', decimals = 0, color = Colors.ember }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number;
  unit?: string; decimals?: number; color?: string;
}) {
  const set = (v: number) => onChange(Math.round(Math.max(min, Math.min(max, v)) * 100) / 100);
  return (
    <View style={s.stepper}>
      <Text style={s.stepLabel}>{label}</Text>
      <View style={s.stepRow}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} style={[s.stepBtn, hardShadow()]} onPress={() => set(value - step)} activeOpacity={0.7}>
          <Text style={s.stepBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={[s.stepValue, { color }]} accessibilityLabel={`${label}: ${value.toFixed(decimals)} ${unit}`}>
          {value.toFixed(decimals)}<Text style={s.stepUnit}>{unit ? ` ${unit}` : ''}</Text>
        </Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Increase ${label}`} style={[s.stepBtn, hardShadow()]} onPress={() => set(value + step)} activeOpacity={0.7}>
          <Text style={s.stepBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// Simple column chart. `goal` draws a reference line.
export function BarChart({ data, goal, color, unit = '', height = 90 }: {
  data: { label: string; value: number | null; highlight?: boolean }[];
  goal?: number | null; color: string; unit?: string; height?: number;
}) {
  const max = Math.max(1, goal ?? 0, ...data.map(d => d.value ?? 0));
  return (
    <View accessibilityRole="image" accessibilityLabel={`Chart: ${data.map(d => `${d.label} ${d.value ?? 'none'}${unit}`).join(', ')}`}>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {goal ? <View style={[s.goalLine, { bottom: (goal / max) * height }]} /> : null}
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{
              height: d.value ? Math.max(3, (d.value / max) * height) : 3,
              backgroundColor: d.value ? color : Colors.border,
              borderRadius: 3,
              borderWidth: d.highlight ? 1.5 : 0, borderColor: Colors.borderStrong,
            }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
        {data.map((d, i) => (
          <Text key={i} style={[s.chartLabel, d.highlight && { color: Colors.text, fontWeight: '800' }]}>{d.label}</Text>
        ))}
      </View>
    </View>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <Text style={s.empty}>{children}</Text>;
}

export function ErrorText({ children }: { children?: string | null }) {
  return children ? <Text style={s.error} accessibilityRole="alert">{children}</Text> : null;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  title: { color: Colors.text, fontSize: 26, fontFamily: Fonts.display, fontWeight: '700' },
  subtitle: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body, marginTop: 2 },

  card: {
    backgroundColor: Colors.card, borderRadius: 16, borderWidth: 2, borderColor: Colors.borderStrong,
    padding: 14, gap: 10, marginBottom: 3,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 2 },

  barTrack: { backgroundColor: Colors.border, borderRadius: 3, overflow: 'hidden' },

  btn: {
    borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong,
    paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  btnText: { color: Colors.onBrand, fontSize: 13, fontFamily: Fonts.hud, letterSpacing: 1.5 },

  chip: {
    borderRadius: 999, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.card,
    paddingVertical: 6, paddingHorizontal: 12,
  },
  chipText: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, fontWeight: '600' },

  field: { gap: 4, flex: 1, minWidth: 0 },
  fieldLabel: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1, minWidth: 0, backgroundColor: Colors.bg, borderWidth: 2, borderColor: Colors.border, borderRadius: 10,
    paddingVertical: 9, paddingHorizontal: 12, color: Colors.text, fontSize: 16, fontFamily: Fonts.body,
  },
  suffix: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body },

  stepper: { gap: 6, flex: 1 },
  stepLabel: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepBtn: {
    width: 40, height: 40, borderRadius: 10, borderWidth: 2, borderColor: Colors.borderStrong,
    backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  stepBtnText: { color: Colors.text, fontSize: 22, fontWeight: '700', lineHeight: 26 },
  stepValue: { fontSize: 24, fontFamily: Fonts.hud, textAlign: 'center', flex: 1 },
  stepUnit: { fontSize: 11, color: Colors.textDim },

  goalLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.textMuted, zIndex: 1 },
  chartLabel: { flex: 1, textAlign: 'center', color: Colors.textMuted, fontSize: 10, fontFamily: Fonts.hud },

  empty: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.body, textAlign: 'center', paddingVertical: 8 },
  error: { color: Colors.wrong, fontSize: 13, fontFamily: Fonts.body, fontWeight: '600' },
});
