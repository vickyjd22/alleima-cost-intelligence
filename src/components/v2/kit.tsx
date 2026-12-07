import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { AppShell } from '../AppShell';
import { PageHeader } from '../PageHeader';
import { Callout, Button } from '../ui';
import { DashCard, CardTitle } from '../DashboardWidgets';
import { GuideCard, ApprovalBanner } from './ScreenFrame';
import { GUIDES } from '../../domain/guides';
import { modules } from '../../config/modules';
import { useAct, statusTone } from './util';
import { StatValueContext } from './working';
import { Icon, type IconName } from '../Icon';
import { StatusChip } from '../StatusChip';
import { useSession } from '../../store/session';
import { useActor } from '../../store/actor';
import { fontStack, palette, type } from '../../theme/tokens';

/* ---------------------------------------------------------------- Screen -- */

/**
 * Standard frame: shell, header, pending approvals for this topic (inline approve / reject) and the
 * "How this screen works" card, then the screen body.
 */
export function Screen({ title, sub, eyebrow, right, children, plain }: { title: string; sub?: string; eyebrow?: string; right?: React.ReactNode; children: React.ReactNode; plain?: boolean }) {
  const { roles } = useSession();
  const pathname = usePathname();
  const mod = modules.find((m) => pathname.includes(m.id));
  const guide = mod ? GUIDES[mod.id] : undefined;
  const kinds = mod?.id === 'step1-dashboard' ? ('all' as const) : guide?.approvalKinds ?? [];
  return (
    <AppShell roles={roles}>
      <PageHeader title={title} sub={sub} eyebrow={eyebrow} right={right} />
      <View style={{ gap: 16 }}>
        {!plain && (kinds === 'all' || kinds.length) ? <ApprovalBanner kinds={kinds} /> : null}
        {!plain && guide ? <GuideCard guide={guide} /> : null}
        {children}
      </View>
    </AppShell>
  );
}

export { useAct, statusTone };

export { NumInput, MiniNum, TextBox, Chips } from './inputs';

/* ------------------------------------------------------------ Small blocks -- */

const ICONS: [RegExp, IconName][] = [
  [/approv|waiting|request|exception/i, 'listChecks'], [/wip|age|oldest/i, 'hourglass'], [/variance|difference|residual|blocker/i, 'activity'],
  [/yield|output|good|loading|breakdown/i, 'gauge'], [/stock|heat|issued|material|rm /i, 'boxes'], [/close|period|calendar|checklist|status/i, 'calendarClock'],
  [/product|routing|operation|work order|run\b/i, 'workflow'], [/cost|rate|margin|profit|nsr|sales|value|contribution|price|pool|allocated|ledger|match/i, 'calculator'],
];
const autoIcon = (label: string): IconName => ICONS.find(([re]) => re.test(label))?.[1] ?? 'layers';

export function Stat({ label, value, sub, tone, onPress, icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'ok' | 'warn' | 'error'; onPress?: () => void; icon?: IconName }) {
  const color = tone === 'ok' ? palette.success : tone === 'warn' ? palette.warning : tone === 'error' ? palette.error : palette.text;
  return (
    <DashCard wash onPress={onPress} accessibilityLabel={`${label}`} style={s.stat}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={s.statIcon}><Icon name={icon ?? autoIcon(label)} size={15} color={palette.tint} strokeWidth={1.9} /></View>
        <Text style={s.statL} numberOfLines={1}>{label}</Text>
      </View>
      <StatValueContext.Provider value>{typeof value === 'string' || typeof value === 'number' ? <View><Text style={[s.statV, { color }]} numberOfLines={1}>{value}</Text></View> : <View>{value}</View>}</StatValueContext.Provider>
      {sub ? (typeof sub === 'string' ? <Text style={s.statS} numberOfLines={2}>{sub}</Text> : sub) : null}
    </DashCard>
  );
}

export function Row({ children, gap = 12 }: { children: React.ReactNode; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{children}</View>;
}

export function Section({ title, sub, right, children }: { title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <DashCard style={{ padding: 18 }}>
      <CardTitle title={title} subtitle={sub} right={right ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{right}</View> : undefined} />
      <View style={{ gap: 12 }}>{children}</View>
    </DashCard>
  );
}

/** Plain table with fixed column widths and numeric alignment; scrolls horizontally on small screens. */
export interface Col<T> { key: string; header: string; width?: number; align?: 'left' | 'right'; render: (r: T) => React.ReactNode }
export function Grid<T>({ cols, rows, empty = 'Nothing here yet', onPress }: { cols: Col<T>[]; rows: T[]; empty?: string; onPress?: (r: T) => void }) {
  if (!rows.length) return <Text style={s.empty}>{empty}</Text>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        <View style={s.gHead}>
          {cols.map((c) => (
            <View key={c.key} style={{ width: c.width ?? 120, paddingRight: 8, alignItems: c.align === 'right' ? 'flex-end' : 'flex-start' }}>
              <Text style={s.gHeadT} numberOfLines={1}>{c.header.toUpperCase()}</Text>
            </View>
          ))}
        </View>
        {rows.map((r, i) => (
          <Pressable key={i} onPress={onPress ? () => onPress(r) : undefined} disabled={!onPress} style={[s.gRow, i % 2 === 1 && { backgroundColor: palette.cardMuted }]}>
            {cols.map((c) => {
              const cell = c.render(r);
              return (
                <View key={c.key} style={{ width: c.width ?? 120, paddingRight: 8, alignItems: c.align === 'right' ? 'flex-end' : 'flex-start', justifyContent: 'center' }}>
                  {typeof cell === 'string' || typeof cell === 'number'
                    ? <Text style={s.gCell} numberOfLines={2}>{cell}</Text>
                    : cell}
                </View>
              );
            })}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

export const T = ({ children, bold, muted, color }: { children: React.ReactNode; bold?: boolean; muted?: boolean; color?: string }) => (
  <Text style={[s.gCell, bold && { fontWeight: '700' }, muted && { color: palette.text3 }, color ? { color } : null]}>{children}</Text>
);

export function SourceTag({ source }: { source: string }) {
  const real = source === 'slide-115' || source === 'slide-111' || source === 'manual' || source === 'template';
  const label = source === 'slide-115' ? 'Slide 115' : source === 'slide-111' ? 'Slide 111' : source === 'manual' ? 'Manual' : source === 'template' ? 'Template' : 'Assumption';
  return <StatusChip label={label} tone={real ? 'ok' : 'warn'} />;
}

export function Note({ children, tone = 'info', title }: { children: React.ReactNode; tone?: 'info' | 'warn' | 'ok' | 'error'; title?: string }) {
  return <Callout tone={tone} title={title}>{children}</Callout>;
}

export { Button, Icon };

/* -------------------------------------------------------- Waiting-on chip -- */

export function WaitingChip({ label, onAct }: { label: string; onAct?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <StatusChip label={`Waiting on: ${label}`} tone="info" />
      {onAct ? <Button label="Switch and act" size="sm" variant="secondary" icon="userCheck" onPress={onAct} /> : null}
    </View>
  );
}

export function useBusy(): { busy: string | null; set: (k: string | null) => void } {
  const [busy, set] = useState<string | null>(null);
  return { busy, set };
}

void useActor;
void Icon;

const s = StyleSheet.create({
  stat: { flexGrow: 1, flexBasis: 190, minWidth: 160, minHeight: 112, padding: 16, gap: 6 },
  statIcon: { width: 28, height: 28, borderRadius: 9, backgroundColor: palette.tintSoft, alignItems: 'center', justifyContent: 'center' },
  statL: { ...type.footnote, color: palette.text2, fontFamily: fontStack, fontWeight: '600', flex: 1 } as never,
  statV: { fontSize: 24, lineHeight: 30, fontWeight: '700', fontFamily: fontStack, letterSpacing: -0.6 },
  statS: { ...type.caption1, color: palette.text2, fontFamily: fontStack } as never,
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' },
  secT: { ...type.headline, color: palette.text, fontFamily: fontStack } as never,
  secS: { ...type.footnote, color: palette.text2, fontFamily: fontStack, marginTop: 2 } as never,
  empty: { ...type.footnote, color: palette.text3, fontFamily: fontStack, paddingVertical: 12 } as never,
  gHead: { flexDirection: 'row', paddingVertical: 9, paddingHorizontal: 6, backgroundColor: palette.cardMuted, borderRadius: 8 },
  gHeadT: { ...type.caption2, color: palette.text3, fontFamily: fontStack, letterSpacing: 0.5 } as never,
  gRow: { flexDirection: 'row', minHeight: 42, paddingVertical: 6, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: palette.separator, alignItems: 'center' },
  gCell: { ...type.footnote, color: palette.text, fontFamily: fontStack } as never,
});
