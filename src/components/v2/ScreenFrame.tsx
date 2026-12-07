import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';
import { Icon } from '../Icon';
import { QuickApproval } from './QuickApproval';
import { CHAINS, isOpen, waitingOn, type ApprovalKind } from '../../domain/workflow';
import { personaForRoles, rolesLabel } from '../../domain/personas';
import { Button } from '../ui';
import { useSession } from '../../store/session';
import type { Guide } from '../../domain/guides';
import { useScenario } from '../../store/scenario';
import { useActor } from '../../store/actor';
import { pendingFor } from '../../store/selectors';
import { fontStack, palette, radius, type } from '../../theme/tokens';

/* ------------------------------------------------------------ Guide card -- */

const useGuideOpen = create<{ open: boolean; toggle: () => void }>((set) => ({ open: true, toggle: () => set((s) => ({ open: !s.open })) }));

function Col({ title, icon, items }: { title: string; icon: 'sliders' | 'calculator' | 'listChecks' | 'eye'; items: string[] }) {
  return (
    <View style={st.col}>
      <View style={st.colHead}>
        <View style={st.colIcon}><Icon name={icon} size={14} color={palette.tint} strokeWidth={2} /></View>
        <Text style={st.colT}>{title}</Text>
      </View>
      {items.map((i) => (
        <View key={i} style={st.bullet}>
          <View style={st.dot} />
          <Text style={st.bulletT}>{i}</Text>
        </View>
      ))}
    </View>
  );
}

/** "How this screen works": inputs, calculation, approval chain and what to check, for a manager walkthrough. */
export function GuideCard({ guide }: { guide: Guide }) {
  const { open, toggle } = useGuideOpen();
  const approval = guide.approvalKinds.length
    ? guide.approvalKinds.map((k) => `${CHAINS[k].label}: ${CHAINS[k].steps.map((x) => x.label).join(' → ')}`)
    : [guide.noApproval ?? 'No approval on this screen'];
  return (
    <View style={st.guide}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={open ? 'Hide how this screen works' : 'Show how this screen works'} style={st.guideHead}>
        <View style={st.guideIcon}><Icon name="presentation" size={16} color="#fff" /></View>
        <View style={{ flex: 1 }}>
          <Text style={st.guideT}>How this screen works</Text>
          {open ? <Text style={st.guideS}>{guide.purpose}</Text> : null}
        </View>
        <Text style={st.ref}>{guide.manual}</Text>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} color={palette.text3} />
      </Pressable>
      {open ? (
        <View style={st.cols}>
          <Col title="You can change" icon="sliders" items={guide.inputs} />
          <Col title="What is calculated" icon="calculator" items={guide.calc} />
          <Col title="Who approves" icon="listChecks" items={approval} />
          <Col title="Check with the manager" icon="eye" items={guide.review} />
        </View>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------- Approval banner -- */

/**
 * Open approvals that belong to this screen, with Approve / Reject right there. Requests waiting
 * for the current persona come first; the others show who has to act, with a switch button.
 * The latest completed request is kept visible so the result of an approval can be shown.
 */
export function ApprovalBanner({ kinds, limit = 3 }: { kinds: ApprovalKind[] | 'all'; limit?: number }) {
  const s = useScenario();
  const actor = useActor();
  const match = (k: ApprovalKind): boolean => kinds === 'all' || kinds.includes(k);
  const mine = pendingFor(s, actor.uid, actor.roles).filter((r) => match(r.kind));
  const mineIds = new Set(mine.map((m) => m.id));
  const others = s.approvals.filter((r) => isOpen(r) && match(r.kind) && !mineIds.has(r.id));
  const shown = kinds === 'all' ? mine : [...mine, ...others];
  const recent = [...s.approvals].reverse().find((r) => r.status === 'Approved' && match(r.kind));
  const actAs = useSession((x) => x.actAs);
  // A request this person just approved that now waits on someone else: say who is next.
  const advanced = s.approvals.filter((r) => {
    if (r.status !== 'InReview' || !match(r.kind) || mineIds.has(r.id)) return false;
    const last = r.history[r.history.length - 1];
    return !!last && last.action === 'StepApproved' && last.uid === actor.uid;
  });
  if (!shown.length && !recent && !advanced.length) return null;
  const list = shown.slice(0, limit);
  return (
    <View style={{ gap: 10 }}>
      {shown.length ? (
        <View style={st.bannerHead}>
          <View style={[st.badge, !mine.length && { backgroundColor: palette.tint }]}><Text style={st.badgeT}>{mine.length || shown.length}</Text></View>
          <Text style={st.bannerT}>{mine.length ? 'Waiting for you to review' : 'Open requests on this screen'}</Text>
        </View>
      ) : null}
      {list.map((r) => <QuickApproval key={r.id} rec={r} />)}
      {shown.length > limit ? <Text style={st.more}>{shown.length - limit} more in the Approvals Inbox</Text> : null}
      {advanced.map((r) => {
        const w = waitingOn(r);
        const who = w ? personaForRoles(w.roles, w.excludeUid) : undefined;
        return (
          <View key={r.id} style={st.hint}>
            <Icon name="checkCircle" size={16} color={palette.success} />
            <Text style={st.hintT}>You approved <Text style={{ fontWeight: '700' }}>{r.title}</Text>. Next: {w?.label} by {w ? rolesLabel(w.roles) : ''}.</Text>
            {who && who.uid !== actor.uid ? <Button label={`Switch to ${who.name}`} size="sm" icon="userCheck" onPress={() => actAs(who.id)} /> : null}
          </View>
        );
      })}
      {recent ? (
        <View style={st.done}>
          <Icon name="checkCircle" size={15} color={palette.success} />
          <Text style={st.doneT}>Last approved: <Text style={{ fontWeight: '700' }}>{recent.title}</Text> ({recent.id}). The change is now in effect.</Text>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  guide: { backgroundColor: palette.card, borderRadius: radius.card, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 12, shadowColor: '#192D37', shadowOpacity: 0.04, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } } as never,
  guideHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  guideIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center' },
  guideT: { fontSize: 14, fontWeight: '700', color: palette.text, fontFamily: fontStack },
  guideS: { ...type.footnote, color: palette.text2, fontFamily: fontStack, marginTop: 2 } as never,
  ref: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  col: { flexGrow: 1, flexBasis: 220, minWidth: 200, backgroundColor: palette.cardMuted, borderRadius: radius.sm, padding: 12, gap: 6 },
  colHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  colIcon: { width: 22, height: 22, borderRadius: 7, backgroundColor: palette.tintSoft, alignItems: 'center', justifyContent: 'center' },
  colT: { ...type.caption1, fontWeight: '800', color: palette.text, fontFamily: fontStack, letterSpacing: 0.3 } as never,
  bullet: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: palette.tint, marginTop: 6 },
  bulletT: { ...type.footnote, color: palette.text, fontFamily: fontStack, flex: 1 } as never,
  done: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: palette.successSoft, borderWidth: 1, borderColor: palette.successBorder },
  doneT: { ...type.footnote, color: palette.text, fontFamily: fontStack, flex: 1 } as never,
  hint: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: 12, borderRadius: radius.card, backgroundColor: palette.tintSoft, borderWidth: 1, borderColor: palette.tintBorder },
  hintT: { ...type.footnote, color: palette.text, fontFamily: fontStack, flex: 1, minWidth: 220 } as never,
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { minWidth: 24, height: 24, borderRadius: 12, backgroundColor: palette.warning, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeT: { color: '#fff', fontWeight: '800', fontSize: 12, fontFamily: fontStack },
  bannerT: { fontSize: 15, fontWeight: '700', color: palette.text, fontFamily: fontStack },
  more: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
