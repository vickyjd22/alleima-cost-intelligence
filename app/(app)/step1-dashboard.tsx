import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar, Button, ProgressRing } from '../../src/components/ui';
import { Icon } from '../../src/components/Icon';
import { AvatarGroup, CardTitle, ComboChart, DashCard, MetricTile, personColor } from '../../src/components/DashboardWidgets';
import { Screen, useAct } from '../../src/components/v2/kit';
import { ApprovalBanner } from '../../src/components/v2/ScreenFrame';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { useSession } from '../../src/store/session';
import { modulesForRoles } from '../../src/config/modules';
import { closeFacts, pendingFor, reconView, wipRows } from '../../src/store/selectors';
import { ENHANCED, closeReadiness } from '../../src/domain/close';
import { isOpen } from '../../src/domain/workflow';
import { PERSONAS } from '../../src/domain/personas';
import { ago, n0, n2 } from '../../src/lib/format';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

export default function Dashboard() {
  const router = useRouter();
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const { roles, actAs, period } = useSession();
  const allowed = new Set(modulesForRoles(roles).map((m) => m.id));
  const seesCost = allowed.has('standard-cost');
  const go = (id: string): void => router.push(`/(app)/${id}` as never);

  const mine = pendingFor(s, actor.uid, actor.roles);
  const open = s.approvals.filter(isOpen);
  const done = s.approvals.filter((a) => a.status === 'Approved');
  const approvalPct = s.approvals.length ? Math.round((done.length / s.approvals.length) * 100) : 0;
  const effective = s.runs.filter((r) => r.status === 'Effective');
  const wip = wipRows(s);
  const wipValue = wip.reduce((a, r) => a + r.carrying, 0);
  const oldest = wip.length ? Math.max(...wip.map((w) => w.days)) : 0;
  const close = s.close[period];
  const ready = closeReadiness(close?.manual ?? {}, closeFacts(s, period));
  const closeTotal = ready.checklistTotal + ready.calendarTotal + ENHANCED.length;
  const closeDone = ready.checklistDone + ready.calendarDone + ENHANCED.filter((e) => close?.manual[e.id]).length;
  const closePct = close?.locked ? 100 : Math.round((closeDone / closeTotal) * 100);
  const recon = reconView(s);
  const slide = effective.find((r) => r.productId === '4156768');

  // who needs to act now (for the demo: tap to switch role)
  const queues = PERSONAS.map((p) => ({ p, items: pendingFor(s, p.uid, p.roles) })).filter((q) => q.items.length > 0);
  const waitingNames = queues.map((q) => q.p.name);
  const activity = [...s.audit].reverse().filter((a) => !/seed/i.test(a.detail)).slice(0, 5);

  const bars = effective.map((r) => Math.round(r.result.total * 10) / 10);
  const yields = effective.map((r) => Math.round(r.result.totalYieldPct * 10) / 10);
  const labels = effective.map((r) => r.productId);

  return (
    <Screen
      plain
      eyebrow={`Alleima Mehsana · ${period.slice(0, 4)}-${period.slice(4)}`}
      title="Dashboard"
      sub="Review, calculate and approve costing with confidence. Everything here is live from the sample data."
      right={<Button label="Open demo guide" icon="presentation" onPress={() => go('demo-guide')} />}
    >
      {/* KPI tiles */}
      <View style={s2.row}>
        <MetricTile icon="listChecks" label="Waiting for you" value={String(mine.length)} sub={mine.length ? `${open.length} open in total` : `Nothing waiting · ${open.length} open overall`} subTone={mine.length ? 'warning' : 'success'} onPress={() => go('approvals')}>
          {waitingNames.length ? <AvatarGroup names={waitingNames} /> : null}
        </MetricTile>
        {seesCost ? (
          <MetricTile icon="calculator" label="Standard cost, 4156768" value={slide ? n2(slide.result.total) : '-'} sub="Slide 115 example · yield 78%" subTone="success" onPress={() => go('standard-cost')} />
        ) : (
          <MetricTile icon="clipboard" label="Open work orders" value={String(s.workOrders.filter((w) => w.status === 'Released' || w.status === 'InProgress').length)} sub={`${s.workOrders.length} in total`} onPress={() => go('work-orders')} />
        )}
        {seesCost ? (
          <MetricTile icon="hourglass" label="WIP carrying value" value={n0(wipValue)} sub={wip.length ? `${wip.length} lots · oldest ${oldest} days` : 'No open lots'} subTone={oldest > 60 ? 'warning' : 'muted'} onPress={() => go('wip')} />
        ) : (
          <MetricTile icon="boxes" label="RM issued to orders" value={`${n0(s.workOrders.reduce((a, w) => a + w.rmIssuedKg, 0))} kg`} sub="all work orders" onPress={() => go('inventory')} />
        )}
        <MetricTile icon="calendarClock" label={`Close ${period.slice(4)}/${period.slice(0, 4)}`} value={`${closePct}%`} sub={close?.locked ? 'Locked' : `${ready.blockers.length} blockers`} subTone={close?.locked || !ready.blockers.length ? 'success' : 'warning'} onPress={() => go('monthly-close')} />
      </View>

      {/* Analytics + who acts + activity */}
      <View style={s2.row}>
        <DashCard style={[s2.card, { flexGrow: 2.3, flexBasis: 460 }]}>
          <CardTitle title="Standard cost per product" subtitle="Bars: cost per kg · line: total yield %" />
          {seesCost && bars.length ? <ComboChart labels={labels} bars={bars} line={yields} barName="Standard cost per kg" lineName="Total yield %" height={236} /> : <Text style={s2.empty}>Cost figures are visible to costing, finance, management and audit roles.</Text>}
        </DashCard>

        <DashCard style={[s2.card, { flexBasis: 270 }]}>
          <CardTitle title="Who needs to act" subtitle="Tap a person to act as them" />
          {queues.length === 0 ? <Text style={s2.empty}>Everything is approved. Start a change from Rate Cards.</Text> : queues.slice(0, 5).map(({ p, items }, i) => (
            <Pressable key={p.id} onPress={() => actAs(p.id)} accessibilityRole="button" accessibilityLabel={`Act as ${p.name}`} style={[s2.person, i < Math.min(queues.length, 5) - 1 && s2.personLine]}>
              <Avatar name={p.name} size={36} color={personColor(p.name)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s2.pName} numberOfLines={1}>{p.name}</Text>
                <Text style={s2.pSub} numberOfLines={1}>{items[0]?.title}</Text>
                <Text style={s2.pMeta}>{items.length} waiting{p.uid === actor.uid ? ' · you' : ''}</Text>
              </View>
              <View style={s2.count}><Text style={s2.countT}>{items.length}</Text></View>
            </Pressable>
          ))}
        </DashCard>

        <DashCard style={[s2.card, { flexBasis: 270 }]}>
          <CardTitle title="Recent activity" subtitle="Latest actions and who did them" />
          {activity.length === 0 ? <Text style={s2.empty}>No activity yet. Raise a change to see the audit trail grow.</Text> : activity.map((a, i) => (
            <View key={a.id + i} style={[s2.person, i < activity.length - 1 && s2.personLine]}>
              <Avatar name={a.actorName} size={32} color={personColor(a.actorName)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s2.pSub} numberOfLines={2}><Text style={s2.pName}>{a.actorName} </Text>{a.action}</Text>
                <Text style={s2.link} numberOfLines={1}>{a.entity} {a.entityId}</Text>
                <Text style={s2.pMeta}>{ago(a.at)}</Text>
              </View>
            </View>
          ))}
        </DashCard>
      </View>

      {/* Approvals for the acting role, inline */}
      <ApprovalBanner kinds="all" limit={2} />

      {/* Guided demo + progress + close */}
      <View style={s2.row}>
        <LinearGradient colors={['#4FC3B7', '#10A99F', '#0B8F87']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s2.teal, { flexBasis: 290 }]}>
          <View style={s2.tealGlow} />
          <Text style={s2.tealH}>Walk the whole flow</Text>
          <Text style={s2.tealS}>Six scripted scenarios cover standard cost, rate and productivity approvals, variance, WIP, reconciliation and month close. Each step says who acts and what number to expect.</Text>
          <View style={{ gap: 8, marginTop: 'auto' }}>
            <Button label="Start scenario 1: standard cost" variant="secondary" icon="calculator" fullWidth onPress={() => go('demo-guide')} />
            <Button label="Real vs assumed data" variant="secondary" icon="database" fullWidth onPress={() => go('data-lineage')} />
          </View>
        </LinearGradient>

        <DashCard style={[s2.card, { flexGrow: 1.4, flexBasis: 360 }]}>
          <CardTitle title="Progress" subtitle="Approvals and month close" />
          <View style={s2.rings}>
            <View style={s2.ringBox}>
              <ProgressRing value={approvalPct} size={112} stroke={13} color={palette.accent} track={palette.filled}>
                <Text style={s2.ringLabel}>Approved</Text>
                <Text style={s2.ringV}>{approvalPct}%</Text>
              </ProgressRing>
              <View style={s2.leg}><View style={[s2.legDot, { backgroundColor: palette.accent }]} /><Text style={s2.legT}>{done.length} of {s.approvals.length} requests</Text></View>
            </View>
            <View style={s2.ringBox}>
              <ProgressRing value={closePct} size={112} stroke={13} color={palette.tint} track={palette.filled}>
                <Text style={s2.ringLabel}>Month close</Text>
                <Text style={s2.ringV}>{closePct}%</Text>
              </ProgressRing>
              <View style={s2.leg}><View style={[s2.legDot, { backgroundColor: palette.tint }]} /><Text style={s2.legT}>{closeDone} of {closeTotal} items</Text></View>
            </View>
          </View>
        </DashCard>

        <DashCard wash style={[s2.card, { flexBasis: 290 }]}>
          <CardTitle title="Month close" subtitle={`${period.slice(0, 4)}-${period.slice(4)} · calendar D+1 to D+12`} />
          <Text style={s2.big}>{closeDone}/{closeTotal}</Text>
          <Text style={s2.bigS}>{close?.locked ? 'Period locked' : ready.blockers[0] ? `Next: ${ready.blockers[0]}` : 'Ready for sign-off'}</Text>
          <View style={s2.chips}>
            <View style={[s2.chip, !recon.closed && s2.chipWarn]}><Icon name={recon.closed ? 'checkCircle' : 'triangleAlert'} size={13} color={recon.closed ? palette.success : palette.warning} /><Text style={s2.chipT}>{recon.closed ? 'Sales reconciled' : `${recon.invalid.length + recon.pcOpen.length} sales exceptions`}</Text></View>
          </View>
          <View style={{ marginTop: 'auto' }}>
            <Button label="Open month close" iconRight="arrowRight" fullWidth onPress={() => go('monthly-close')} />
          </View>
        </DashCard>
      </View>

      <Pressable onPress={() => { s.reset(); act({ ok: true, errors: [] }, 'Sample data restored'); }} accessibilityRole="button" style={s2.reset}>
        <Icon name="rotateCcw" size={13} color={palette.text3} />
        <Text style={s2.resetT}>Reset to sample data</Text>
      </Pressable>
    </Screen>
  );
}

const s2 = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' },
  card: { flexGrow: 1, minWidth: 250 },
  empty: { ...type.footnote, color: palette.text3, fontFamily: fontStack } as never,
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, cursor: 'pointer' } as never,
  personLine: { borderBottomWidth: 1, borderBottomColor: palette.separator },
  pName: { fontSize: 13, fontWeight: '700', color: palette.text, fontFamily: fontStack },
  pSub: { ...type.caption1, color: palette.text2, fontFamily: fontStack, marginTop: 1 } as never,
  pMeta: { ...type.caption1, color: palette.text3, fontFamily: fontStack, marginTop: 2 } as never,
  link: { ...type.caption1, color: palette.tint, fontWeight: '600', fontFamily: fontStack } as never,
  count: { minWidth: 24, height: 24, borderRadius: 12, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  countT: { color: '#fff', fontSize: 12, fontWeight: '800', fontFamily: fontStack },
  teal: { flexGrow: 1, minWidth: 260, borderRadius: radius.card, padding: 20, overflow: 'hidden', minHeight: 230 },
  tealGlow: { position: 'absolute', right: -60, top: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.14)' },
  tealH: { fontSize: 18, fontWeight: '700', color: '#fff', fontFamily: fontStack, letterSpacing: -0.3 },
  tealS: { ...type.footnote, color: 'rgba(255,255,255,0.9)', marginTop: 6, marginBottom: 14, fontFamily: fontStack } as never,
  rings: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', gap: 16, marginTop: 4 },
  ringBox: { alignItems: 'center', gap: 10 },
  ringLabel: { ...type.caption2, color: palette.text2, fontFamily: fontStack } as never,
  ringV: { fontSize: 21, fontWeight: '800', color: palette.text, fontFamily: fontStack },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legDot: { width: 8, height: 8, borderRadius: 4 },
  legT: { ...type.caption1, color: palette.text2, fontFamily: fontStack } as never,
  big: { fontSize: 40, lineHeight: 46, fontWeight: '800', color: palette.text, fontFamily: fontStack, letterSpacing: -1, textAlign: 'center', marginTop: 4 },
  bigS: { ...type.footnote, color: palette.text2, textAlign: 'center', fontFamily: fontStack, marginBottom: 10 } as never,
  chips: { alignItems: 'center', marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: palette.successSoft },
  chipWarn: { backgroundColor: palette.warningSoft },
  chipT: { ...type.caption1, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  reset: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', padding: 6, cursor: 'pointer' } as never,
  resetT: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
