import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../ui';
import { Icon, type IconName } from '../Icon';
import { StatusChip } from '../StatusChip';
import { CHAINS, waitingOn, whyCannotDecide, type ApprovalKind, type ApprovalRecord } from '../../domain/workflow';
import { personaByUid, personaForRoles, rolesLabel } from '../../domain/personas';
import { useScenario } from '../../store/scenario';
import { describeRecord, deltaOf } from '../../store/describe';
import { useActor } from '../../store/actor';
import { useSession } from '../../store/session';
import { dateTime, n2, signed } from '../../lib/format';
import { statusTone, useAct } from './util';
import { NumInput, TextBox } from './inputs';
import { fontStack, palette, radius, type } from '../../theme/tokens';

const KIND_ICON: Record<ApprovalKind, IconName> = {
  stdCostRun: 'calculator', rateChange: 'wallet', productivityChange: 'sliders', bomRouting: 'workflow', newProduct: 'package',
  variance: 'activity', manualAllocation: 'layers', wipAdjustment: 'hourglass', abnormalLoss: 'triangleAlert',
  policyChange: 'fileText', monthClose: 'calendarClock', periodUnlock: 'lock',
};

/** What the request changes and what it does to cost: shown on cards, in the inbox and in history panels. */
export function ChangeSummary({ rec }: { rec: ApprovalRecord }) {
  const s = useScenario();
  const d = describeRecord(s, rec);
  return (
    <View style={st.change}>
      <Text style={st.changeH}>WHAT CHANGES</Text>
      {d.lines.map((l, i) => <Text key={i} style={st.changeT}>{l}</Text>)}
      {d.impacts.length ? (
        <View style={{ marginTop: 8, gap: 6 }}>
          <Text style={st.changeH}>EFFECT ON STANDARD COST</Text>
          {d.impacts.map((i) => {
            const dl = deltaOf(i);
            const up = dl > 0.00005;
            const down = dl < -0.00005;
            return (
              <View key={i.label} style={st.impact}>
                <Text style={st.impactL}>{i.label}</Text>
                <Text style={st.impactV}>{n2(i.before)}  →  {n2(i.after)}</Text>
                <View style={[st.delta, { backgroundColor: up ? palette.errorSoft : down ? palette.successSoft : palette.filled }]}>
                  <Icon name={up ? 'trendingUp' : down ? 'trendingDown' : 'minus'} size={12} color={up ? palette.error : down ? palette.success : palette.text3} />
                  <Text style={[st.deltaT, { color: up ? palette.error : down ? palette.success : palette.text3 }]}>{up || down ? signed(dl) : 'no change'}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Chain progress as connected pills: done, now, todo. */
export function ChainDots({ rec }: { rec: ApprovalRecord }) {
  const def = CHAINS[rec.kind];
  return (
    <View style={st.chain}>
      {def.steps.map((step, i) => {
        const done = rec.status === 'Approved' || ((rec.status === 'InReview' || rec.status === 'Rejected') && rec.step > i);
        const now = rec.status === 'InReview' && rec.step === i;
        const rej = rec.status === 'Rejected' && rec.step === i;
        return (
          <React.Fragment key={step.label}>
            {i > 0 ? <View style={[st.link, done && { backgroundColor: palette.success }]} /> : null}
            <View style={[st.pill, done && st.pillDone, now && st.pillNow, rej && st.pillRej]}>
              <Icon name={done ? 'check' : rej ? 'x' : now ? 'clock' : 'circle'} size={11} color={done ? palette.success : rej ? palette.error : now ? '#fff' : palette.text3} strokeWidth={2.4} />
              <Text style={[st.pillT, now && { color: '#fff' }, done && { color: palette.success }, rej && { color: palette.error }]} numberOfLines={1}>{step.label}</Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

/**
 * Approval card built for a live demo: what is being asked, what it does to cost, who must act,
 * and the Approve / Reject buttons right there. When the current person cannot act, it says why
 * and offers to switch to the person who can.
 */
export function QuickApproval({ rec, defaultOpen = false }: { rec: ApprovalRecord; defaultOpen?: boolean }) {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const actAs = useSession((x) => x.actAs);
  const [comment, setComment] = useState('');
  const [reject, setReject] = useState(false);
  const [hist, setHist] = useState(defaultOpen);
  const [revText, setRevText] = useState<string | null>(null);
  const [revNum, setRevNum] = useState<number | null>(null);
  const def = CHAINS[rec.kind];
  const d = describeRecord(s, rec);
  const w = waitingOn(rec);
  const why = rec.status === 'InReview' ? whyCannotDecide(rec, actor) : null;
  const isMaker = actor.uid === rec.makerUid;
  const canDecide = rec.status === 'InReview' && !why;
  const next = w ? personaForRoles(w.roles, w.excludeUid) : undefined;
  const maker = personaByUid(rec.makerUid);
  const reviewedVersion = rec.version;

  return (
    <View style={st.card}>
      <View style={st.top}>
        <View style={st.ico}><Icon name={KIND_ICON[rec.kind]} size={18} color={palette.tint} /></View>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={st.title}>{rec.title}</Text>
          <Text style={st.sub}>{def.label} · {rec.id} · v{rec.version} · raised by {rec.makerName} · {dateTime(rec.createdAt)}</Text>
        </View>
        <StatusChip label={rec.status === 'InReview' ? 'In review' : rec.status} tone={statusTone(rec.status)} />
      </View>

      {d.headline ? <Text style={st.headline}>{d.headline}</Text> : null}
      <ChainDots rec={rec} />
      <ChangeSummary rec={rec} />

      {w ? (
        <View style={st.wait}>
          <Icon name="userCheck" size={14} color={palette.tintPressed} />
          <Text style={st.waitT}>Waiting on {rolesLabel(w.roles)} · {w.label}</Text>
        </View>
      ) : null}

      {canDecide ? (
        <View style={{ gap: 8, marginTop: 10 }}>
          {reject ? (
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Reason for rejecting (required)"
              placeholderTextColor={palette.text3 as never}
              multiline
              accessibilityLabel="Reason for rejecting"
              style={st.input as never}
            />
          ) : null}
          <View style={st.actions}>
            {!reject ? (
              <>
                <Button label="Approve" variant="success" icon="check" onPress={() => { act(s.decideRecord(actor, rec.id, 'approve', '', reviewedVersion), 'Approved'); }} />
                <Button label="Reject" variant="secondary" icon="x" onPress={() => setReject(true)} />
              </>
            ) : (
              <>
                <Button label="Confirm reject" variant="danger" icon="x" onPress={() => { if (act(s.decideRecord(actor, rec.id, 'reject', comment, reviewedVersion), 'Rejected, returned to the maker')) { setReject(false); setComment(''); } }} />
                <Button label="Cancel" variant="ghost" onPress={() => { setReject(false); setComment(''); }} />
              </>
            )}
          </View>
        </View>
      ) : null}

      {rec.status === 'InReview' && why ? (
        <View style={st.blocked}>
          <Icon name="shieldAlert" size={15} color={palette.warning} />
          <Text style={st.blockedT}>{isMaker ? 'You raised this, so you cannot approve it (rule APR-01).' : why}</Text>
          {next && next.uid !== actor.uid ? <Button label={`Switch to ${next.name}`} size="sm" icon="userCheck" onPress={() => actAs(next.id)} /> : null}
        </View>
      ) : null}

      {(rec.status === 'Draft' || rec.status === 'Rejected') && isMaker ? (
        <View style={st.rev}>
          <Text style={st.changeH}>REVISE BEFORE {rec.status === 'Rejected' ? 'RESUBMITTING' : 'SUBMITTING'} (SAVES A NEW VERSION)</Text>
          <TextBox label="Reason / explanation" value={revText ?? rec.summary} onChange={setRevText} multiline />
          {rec.kind === 'rateChange' ? <NumInput label="Variable pool per year" value={revNum ?? Number((rec.payload.next as { poolVariable: number }).poolVariable)} onChange={setRevNum} /> : null}
          {rec.kind === 'productivityChange' && (rec.payload.change as { flat?: number }).flat !== undefined ? <NumInput label="New productivity" unit="kg/h" value={revNum ?? Number((rec.payload.change as { flat: number }).flat)} onChange={setRevNum} /> : null}
          <View style={st.actions}>
            <Button label="Save revision" size="sm" variant="secondary" onPress={() => {
              let payload: Record<string, unknown> | undefined;
              if (revNum !== null && rec.kind === 'rateChange') payload = { next: { ...(rec.payload.next as object), poolVariable: revNum } };
              if (revNum !== null && rec.kind === 'productivityChange') payload = { change: { flat: revNum } };
              if (act(s.reviseApproval(actor, rec.id, { summary: revText ?? undefined, payload }), `Revised to v${rec.version + 1}`)) { setRevText(null); setRevNum(null); }
            }} />
            {rec.status === 'Draft' && rec.kind === 'stdCostRun' ? <Button label="Recalculate from current masters" size="sm" variant="secondary" icon="refresh" onPress={() => act(s.recalculateRun(actor, String(rec.payload.runId)), 'Recalculated')} /> : null}
          </View>
        </View>
      ) : null}

      {(rec.status === 'Draft' || rec.status === 'Rejected') ? (
        <View style={[st.actions, { marginTop: 10 }]}>
          {isMaker ? (
            <Button label={rec.status === 'Rejected' ? 'Resubmit' : 'Submit for approval'} icon="arrowRight" onPress={() => act(s.submit(actor, rec.id), 'Submitted for approval')} />
          ) : maker ? (
            <Button label={`Switch to ${maker.name} to ${rec.status === 'Rejected' ? 'fix and resubmit' : 'submit'}`} size="sm" icon="userCheck" variant="secondary" onPress={() => actAs(maker.id)} />
          ) : null}
        </View>
      ) : null}

      {rec.status === 'Rejected' ? (() => {
        const r = [...rec.history].reverse().find((h) => h.action === 'Rejected');
        return r ? <View style={st.rej}><Text style={st.rejT}>Rejected by {r.name}: {r.comment}</Text></View> : null;
      })() : null}

      <Pressable onPress={() => setHist((v) => !v)} accessibilityRole="button" style={st.histBtn}>
        <Icon name={hist ? 'chevronDown' : 'chevronRight'} size={13} color={palette.text3} />
        <Text style={st.histBtnT}>{hist ? 'Hide history' : `History (${rec.history.length})`}</Text>
      </Pressable>
      {hist ? (
        <View style={{ gap: 4 }}>
          {[...rec.history].reverse().map((h, i) => (
            <Text key={i} style={st.sub}>{dateTime(h.at)} · {h.action}{h.step !== undefined ? ` (step ${h.step + 1})` : ''} · {h.name}{h.comment ? ` · "${h.comment}"` : ''}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: palette.card, borderRadius: radius.card, borderWidth: 1, borderColor: palette.border, padding: 16, gap: 10, shadowColor: '#192D37', shadowOpacity: 0.05, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } } as never,
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  ico: { width: 38, height: 38, borderRadius: 12, backgroundColor: palette.tintSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: palette.text, fontFamily: fontStack, letterSpacing: -0.2 },
  sub: { ...type.caption1, color: palette.text2, fontFamily: fontStack, marginTop: 2 } as never,
  headline: { ...type.callout, fontWeight: '600', color: palette.text, fontFamily: fontStack } as never,
  chain: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  link: { width: 16, height: 2, backgroundColor: palette.border },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, minHeight: 28, borderRadius: radius.pill, backgroundColor: palette.filled },
  pillDone: { backgroundColor: palette.successSoft },
  pillNow: { backgroundColor: palette.tint },
  pillRej: { backgroundColor: palette.errorSoft },
  pillT: { ...type.caption1, fontWeight: '700', color: palette.text2, fontFamily: fontStack } as never,
  change: { backgroundColor: palette.cardMuted, borderRadius: radius.sm, padding: 12, gap: 3 },
  changeH: { ...type.caption2, color: palette.text3, fontFamily: fontStack, letterSpacing: 0.8, marginBottom: 2 } as never,
  changeT: { ...type.footnote, color: palette.text, fontFamily: fontStack } as never,
  impact: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  impactL: { ...type.footnote, color: palette.text2, fontFamily: fontStack, minWidth: 170 } as never,
  impactV: { ...type.footnote, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  deltaT: { ...type.caption1, fontWeight: '700', fontFamily: fontStack } as never,
  wait: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  waitT: { ...type.footnote, fontWeight: '600', color: palette.tintPressed, fontFamily: fontStack } as never,
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  input: { borderWidth: 1, borderColor: palette.borderStrong, borderRadius: radius.input, padding: 10, minHeight: 56, fontSize: 13.5, color: palette.text, fontFamily: fontStack, outlineStyle: 'none' } as never,
  blocked: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 10, borderRadius: radius.sm, backgroundColor: palette.warningSoft, borderWidth: 1, borderColor: palette.warningBorder },
  blockedT: { ...type.footnote, color: palette.text, fontFamily: fontStack, flex: 1, minWidth: 200 } as never,
  rev: { gap: 8, padding: 12, borderRadius: radius.sm, backgroundColor: palette.cardMuted },
  rej: { padding: 10, borderRadius: radius.sm, backgroundColor: palette.errorSoft },
  rejT: { ...type.footnote, color: palette.error, fontFamily: fontStack, fontWeight: '600' } as never,
  histBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  histBtnT: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
