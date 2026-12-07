import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { fontStack, palette, radius, type } from '../../theme/tokens';

/* ---------------------------------------------------------------- Inputs -- */

export function NumInput({ label, value, onChange, unit, width = 150, hint, disabled }: {
  label: string; value: number; onChange: (n: number) => void; unit?: string; width?: number; hint?: string; disabled?: boolean;
}) {
  const [text, setText] = useState(String(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus && Number(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ minWidth: width, flexGrow: 1, flexBasis: width }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.box, focus && s.boxFocus, disabled && { opacity: 0.55 }]}>
        <TextInput
          value={text}
          editable={!disabled}
          onFocus={() => setFocus(true)}
          onBlur={() => { setFocus(false); setText(String(value)); }}
          onChangeText={(t) => {
            const clean = t.replace(/[^0-9.\-]/g, '');
            setText(clean);
            const n = clean === '' || clean === '-' || clean === '.' ? 0 : Number(clean);
            if (Number.isFinite(n)) onChange(n);
          }}
          keyboardType="decimal-pad"
          accessibilityLabel={label}
          style={s.input as never}
        />
        {unit ? <Text style={s.unit}>{unit}</Text> : null}
      </View>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Compact numeric cell for tables (no label). */
export function MiniNum({ value, onChange, width = 84, disabled, changed }: { value: number; onChange: (n: number) => void; width?: number; disabled?: boolean; changed?: boolean }) {
  const [text, setText] = useState(String(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus && Number(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <TextInput
      value={text}
      editable={!disabled}
      onFocus={() => setFocus(true)}
      onBlur={() => { setFocus(false); setText(String(value)); }}
      onChangeText={(t) => {
        const clean = t.replace(/[^0-9.\-]/g, '');
        setText(clean);
        const n = clean === '' || clean === '-' || clean === '.' ? 0 : Number(clean);
        if (Number.isFinite(n)) onChange(n);
      }}
      keyboardType="decimal-pad"
      style={[s.mini, { width }, changed && { borderColor: palette.warning, backgroundColor: palette.warningSoft }, disabled && { opacity: 0.5 }] as never}
    />
  );
}

export function TextBox({ label, value, onChange, placeholder, width = 220, multiline, disabled }: {
  label: string; value: string; onChange: (t: string) => void; placeholder?: string; width?: number; multiline?: boolean; disabled?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ minWidth: width, flexGrow: 1, flexBasis: width }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.box, focus && s.boxFocus, disabled && { opacity: 0.55 }]}>
        <TextInput
          value={value}
          editable={!disabled}
          onChangeText={onChange}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholder={placeholder}
          placeholderTextColor={palette.text3 as never}
          multiline={multiline}
          accessibilityLabel={label}
          style={[s.input, multiline && { minHeight: 64, textAlignVertical: 'top' }] as never}
        />
      </View>
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable key={o.id} onPress={() => onChange(o.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipT, on && { color: '#fff' }]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}


const s = StyleSheet.create({
  label: { ...type.caption1, color: palette.text2, fontFamily: fontStack, fontWeight: '600', marginBottom: 5 } as never,
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: palette.borderStrong, borderRadius: radius.input, backgroundColor: palette.card, paddingHorizontal: 10, minHeight: 42 },
  boxFocus: { borderColor: palette.tint },
  input: { flex: 1, fontSize: 14, color: palette.text, paddingVertical: 8, fontFamily: fontStack, outlineStyle: 'none' } as never,
  unit: { ...type.caption1, color: palette.text3, marginLeft: 6, fontFamily: fontStack } as never,
  mini: { height: 34, borderWidth: 1, borderColor: palette.borderStrong, borderRadius: radius.sm, paddingHorizontal: 8, fontSize: 13, color: palette.text, backgroundColor: palette.card, fontFamily: fontStack, textAlign: 'right', outlineStyle: 'none' } as never,
  hint: { ...type.caption2, color: palette.text3, marginTop: 3, fontFamily: fontStack } as never,
  chip: { paddingHorizontal: 12, minHeight: 34, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: palette.tint, borderColor: palette.tint },
  chipT: { ...type.caption1, fontWeight: '600', color: palette.text2, fontFamily: fontStack } as never,
});
