import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Callout, Card } from '../ui';
import { StatusChip } from '../StatusChip';
import { Icon } from '../Icon';
import { CHAINS, waitingOn, whyCannotDecide, type ApprovalRecord } from '../../domain/workflow';
import { personaForRoles, rolesLabel } from '../../domain/personas';
import { useScenario } from '../../store/scenario';
import { useActor } from '../../store/actor';
import { useSession } from '../../store/session';
import { dateTime } from '../../lib/format';
import { ChangeSummary } from './QuickApproval';
import { NumInput, TextBox, WaitingChip, statusTone, useAct } from './kit';
import { fontStack, palette, radius, type } from '../../theme/tokens';

/**
 * One governed record: where it is in its chain, who must act next (with a switch-and-act shortcut),
 * and the actions the current persona may take. Refusals (maker-checker, wrong role, stale version)
 * are shown, not hidden, so the controls can be demonstrated.
 */
export function ApprovalPanel({ rec, children }: { rec: ApprovalRecord; children?: React.ReactNode }) {
  const actor = useActor();
  const act = useAct();
  const actAs = useSession((s) => s.actAs);
  const { submit, decideRecord, withdraw, reviseApproval } = useScenario();
  const [revSummary, setRevSummary] = useState<string | null>(null);
  const [revNum, setRevNum] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const def = CHAINS[rec.kind];
  const w = waitingOn(rec);
  const why = rec.status === 'InReview' ? whyCannotDecide(rec, actor) : null;
  const isMaker = actor.uid === rec.makerUid;
  const next = w ? personaForRoles(w.roles, w.excludeUid) : undefined;
  const lastReject = [...rec.history].reverse().find((h) => h.action === 'Rejected');

  return (
    <Card>
      <View style={s.head}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text style={s.title}>{rec.title}</Text>
          <Text style={s.sub}>{def.label} · {rec.id} · v{rec.version} · {def.manualRef}</Text>
        </View>
        <StatusChip label={rec.status === 'InReview' ? `In review: ${def.steps[rec.step]?.label ?? ''}` : rec.status} tone={statusTone(rec.status)} />
      </View>
      {rec.summary ? <Text style={s.summary}>{rec.summary}</Text> : null}
      {children ?? <ChangeSummary rec={rec} />}

      {w ? (
        <View style={{ marginTop: 10 }}>
          <WaitingChip
            label={`${rolesLabel(w.roles)} (${w.label})`}
            onAct={next && next.uid !== actor.uid ? () => { actAs(next.id); } : undefined}
          />
        </View>
      ) : null}

      <View style={s.steps}>
        {def.steps.map((st, i) => {
          const done = rec.status === 'Approved' || (rec.status === 'InReview' && rec.step > i) || (rec.status === 'Rejected' && rec.step > i);
          const now = rec.status === 'InReview' && rec.step === i;
          const by = rec.history.find((h) => (h.action === 'StepApproved' || h.action === 'Approved') && h.step === i);
          return (
            <View key={st.label} style={[s.step, now && s.stepNow, done && s.stepDone]}>
              <Icon name={done ? 'checkCircle' : now ? 'clock' : 'circle'} size={14} color={done ? palette.success : now ? palette.tint : palette.text3} />
              <View style={{ flex: 1 }}>
                <Text style={s.stepT}>{st.label}</Text>
                <Text style={s.sub}>{by ? `${by.name} · ${dateTime(by.at)}` : rolesLabel(st.roles)}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {rec.status === 'Rejected' && lastReject ? (
        <View style={{ marginTop: 10 }}>
          <Callout tone="error" title={`Rejected by ${lastReject.name}`}>{lastReject.comment ?? ''}</Callout>
        </View>
      ) : null}

      {(rec.status === 'Draft' || rec.status === 'Rejected') && isMaker ? (
        <View style={s.rev}>
          <Text style={s.histH}>REVISE BEFORE RESUBMITTING</Text>
          <TextBox label="Reason / explanation" value={revSummary ?? rec.summary} onChange={setRevSummary} multiline />
          {rec.kind === 'rateChange' ? (
            <NumInput label="Variable pool per year" value={revNum ?? Number((rec.payload.next as { poolVariable: number }).poolVariable)} onChange={setRevNum} />
          ) : null}
          {rec.kind === 'productivityChange' && (rec.payload.change as { flat?: number }).flat !== undefined ? (
            <NumInput label="New productivity" unit="kg/h" value={revNum ?? Number((rec.payload.change as { flat: number }).flat)} onChange={setRevNum} />
          ) : null}
          <Button label="Save revision" size="sm" variant="secondary" onPress={() => {
            let payload: Record<string, unknown> | undefined;
            if (revNum !== null && rec.kind === 'rateChange') payload = { next: { ...(rec.payload.next as object), poolVariable: revNum } };
            if (revNum !== null && rec.kind === 'productivityChange') payload = { change: { flat: revNum } };
            if (act(reviseApproval(actor, rec.id, { summary: revSummary ?? undefined, payload }), `Revised to v${rec.version + 1}`)) { setRevSummary(null); setRevNum(null); }
          }} />
        </View>
      ) : null}

      <View style={s.actions}>
        {(rec.status === 'Draft' || rec.status === 'Rejected') && isMaker ? (
          <Button label={rec.status === 'Rejected' ? 'Resubmit' : 'Submit for approval'} icon="arrowRight" onPress={() => act(submit(actor, rec.id), 'Submitted for approval')} />
        ) : null}
        {(rec.status === 'Draft' || rec.status === 'Rejected') && !isMaker ? (
          <Text style={s.sub}>Only the maker ({rec.makerName}) can submit this. Use the role switcher.</Text>
        ) : null}
        {rec.status === 'InReview' && isMaker ? (
          <Button label="Withdraw" variant="secondary" onPress={() => act(withdraw(actor, rec.id), 'Withdrawn')} />
        ) : null}
      </View>

      {rec.status === 'InReview' && !why ? (
        <View style={{ gap: 10, marginTop: 6 }}>
          <TextBox label="Comment (required to reject)" value={comment} onChange={setComment} placeholder="Reason, evidence or instruction" multiline />
          <View style={s.actions}>
            <Button label="Approve" variant="success" icon="check" onPress={() => { if (act(decideRecord(actor, rec.id, 'approve', comment, rec.version), 'Approved')) setComment(''); }} />
            <Button label="Reject" variant="danger" icon="x" onPress={() => { if (act(decideRecord(actor, rec.id, 'reject', comment, rec.version), 'Rejected, returned to maker')) setComment(''); }} />
          </View>
        </View>
      ) : null}
      {rec.status === 'InReview' && why ? (
        <View style={{ marginTop: 6 }}>
          <Callout tone="warn" title="You cannot decide this as the current persona">{why}</Callout>
          <View style={[s.actions, { marginTop: 8 }]}>
            <Button
              label="Try approving anyway (demo the control)"
              variant="ghost" size="sm"
              onPress={() => act(decideRecord(actor, rec.id, 'approve', comment, rec.version))}
            />
          </View>
        </View>
      ) : null}

      {rec.history.length ? (
        <View style={s.hist}>
          <Text style={s.histH}>History</Text>
          {[...rec.history].reverse().map((h, i) => (
            <Text key={i} style={s.sub}>
              {dateTime(h.at)} · {h.action}{h.step !== undefined ? ` (step ${h.step + 1})` : ''} · {h.name}{h.comment ? ` · "${h.comment}"` : ''}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', justifyContent: 'space-between' },
  title: { ...type.headline, color: palette.text, fontFamily: fontStack } as never,
  sub: { ...type.caption1, color: palette.text2, fontFamily: fontStack, marginTop: 2 } as never,
  summary: { ...type.footnote, color: palette.text, fontFamily: fontStack, marginTop: 8 } as never,
  steps: { gap: 6, marginTop: 12 },
  step: { flexDirection: 'row', gap: 9, alignItems: 'center', padding: 9, borderRadius: radius.sm, backgroundColor: palette.cardMuted, borderWidth: 1, borderColor: 'transparent' },
  stepNow: { borderColor: palette.tint, backgroundColor: palette.tintSoft },
  stepDone: { backgroundColor: palette.successSoft },
  stepT: { ...type.footnote, fontWeight: '600', color: palette.text, fontFamily: fontStack } as never,
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' },
  rev: { marginTop: 10, gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: palette.cardMuted },
  hist: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.separator, gap: 3 },
  histH: { ...type.caption1, fontWeight: '700', color: palette.text3, fontFamily: fontStack, letterSpacing: 0.5 } as never,
});
