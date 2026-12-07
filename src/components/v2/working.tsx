import React, { createContext, useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';
import type { Working } from '../../domain/standardCost/types';
import { DetailDrawer } from '../DetailDrawer';
import { Icon } from '../Icon';
import { fontStack, palette, radius, type } from '../../theme/tokens';

/** "Show the working": any figure opens the formula, substituted numbers, inputs and source. */
interface PanelState { items: Working[] | null; title: string; open: (title: string, w: Working | Working[]) => void; close: () => void }
export const useWorkingPanel = create<PanelState>((set) => ({
  items: null, title: '',
  open: (title, w) => set({ items: Array.isArray(w) ? w : [w], title }),
  close: () => set({ items: null }),
}));

/** Set by Stat tiles so a figure inside renders at headline size. */
export const StatValueContext = createContext(false);

/** A number that can be tapped to see how it was calculated. */
export function Fig({ children, w, title, bold, color }: { children: React.ReactNode; w?: Working | Working[]; title?: string; bold?: boolean; color?: string }) {
  const open = useWorkingPanel((s) => s.open);
  const big = useContext(StatValueContext);
  if (!w) return <Text style={[styles.plain, big && styles.big, bold && styles.bold, color ? { color } : null]}>{children}</Text>;
  const first = Array.isArray(w) ? w[0] : w;
  const label = `Show the working for ${first?.label ?? 'this figure'}`;
  const openIt = (): void => open(title ?? first?.label ?? 'Working', w);
  if (big) {
    // Headline tile: the number, and an explicit button under it.
    return (
      <View style={{ gap: 6, alignItems: 'flex-start' }}>
        <Text style={[styles.big, color ? { color } : null]}>{children}</Text>
        <Pressable onPress={openIt} accessibilityRole="button" accessibilityLabel={label} style={styles.workBtn}>
          <Icon name="calculator" size={12} color={palette.tintPressed} strokeWidth={2} />
          <Text style={styles.workBtnT}>Show working</Text>
        </Pressable>
      </View>
    );
  }
  // In a table: a visible chip with the number and an info icon.
  return (
    <Pressable onPress={openIt} accessibilityRole="button" accessibilityLabel={label} style={styles.fig}>
      <Text style={[styles.figT, bold && styles.bold, color ? { color } : null]}>{children}</Text>
      <Icon name="info" size={12} color={palette.tintPressed} strokeWidth={2.2} />
    </Pressable>
  );
}

export function WorkingHost() {
  const { items, title, close } = useWorkingPanel();
  return (
    <DetailDrawer visible={!!items} title={title || 'Working'} onClose={close}>
      {(items ?? []).map((w) => (
        <View key={w.id} style={styles.block}>
          <Text style={styles.label}>{w.label}</Text>
          <Text style={styles.k}>Formula</Text>
          <Text style={styles.formula}>{w.formula}</Text>
          <Text style={styles.k}>With your numbers</Text>
          <Text style={styles.formula}>{w.substituted}</Text>
          <View style={styles.resRow}>
            <Text style={styles.k}>Result</Text>
            <Text style={styles.res}>{w.value} <Text style={styles.unit}>{w.unit}</Text></Text>
          </View>
          {w.inputs.length ? <Text style={[styles.k, { marginTop: 8 }]}>Inputs</Text> : null}
          {w.inputs.map((i) => (
            <View key={i.name} style={styles.kv}>
              <Text style={styles.kvK}>{i.name}</Text>
              <Text style={styles.kvV}>{String(i.value)}</Text>
            </View>
          ))}
          <Text style={styles.src}>Source: {w.source}</Text>
        </View>
      ))}
    </DetailDrawer>
  );
}

const styles = StyleSheet.create({
  plain: { ...type.footnote, color: palette.text, fontFamily: fontStack } as never,
  bold: { fontWeight: '700' },
  big: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.6 },
  fig: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: palette.tintSoft, borderWidth: 1, borderColor: palette.tintBorder, cursor: 'pointer' } as never,
  figT: { ...type.footnote, color: palette.text, fontFamily: fontStack } as never,
  workBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: palette.tintSoft, borderWidth: 1, borderColor: palette.tintBorder, cursor: 'pointer' } as never,
  workBtnT: { ...type.caption1, fontWeight: '700', color: palette.tintPressed, fontFamily: fontStack } as never,
  block: { paddingBottom: 16, marginBottom: 14, borderBottomWidth: 1, borderBottomColor: palette.separator },
  label: { ...type.headline, color: palette.text, fontFamily: fontStack, marginBottom: 6 } as never,
  k: { ...type.caption1, color: palette.text3, fontFamily: fontStack, marginTop: 6, letterSpacing: 0.4 } as never,
  formula: { ...type.footnote, color: palette.text, fontFamily: fontStack, backgroundColor: palette.cardMuted, borderRadius: radius.sm, padding: 8, marginTop: 3 } as never,
  resRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  res: { ...type.title3, color: palette.tintPressed, fontFamily: fontStack, fontWeight: '800' } as never,
  unit: { ...type.caption1, color: palette.text3 } as never,
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: palette.separator, gap: 12 },
  kvK: { ...type.caption1, color: palette.text2, fontFamily: fontStack, flex: 1 } as never,
  kvV: { ...type.caption1, color: palette.text, fontFamily: fontStack, fontWeight: '600', flex: 1, textAlign: 'right' } as never,
  src: { ...type.caption1, color: palette.text3, fontFamily: fontStack, marginTop: 8 } as never,
});
