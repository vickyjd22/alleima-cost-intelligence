import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { Avatar } from '../ui';
import { DetailDrawer } from '../DetailDrawer';
import { PERSONAS, personaById } from '../../domain/personas';
import { useSession } from '../../store/session';
import { useScenario } from '../../store/scenario';
import { pendingFor } from '../../store/selectors';
import { fontStack, palette, radius, type } from '../../theme/tokens';

/** Persistent "acting as" control: switch persona without signing out (demo accounts, no password). */
export function RoleSwitcher({ compact }: { compact?: boolean }) {
  const { personaId, actAs } = useSession();
  const [open, setOpen] = useState(false);
  const me = personaById(personaId);
  // Subscribe to the whole store (stable reference) and derive counts here: a selector that builds a
  // new object each call would re-render forever.
  const store = useScenario();
  const counts = Object.fromEntries(PERSONAS.map((p) => [p.id, pendingFor(store, p.uid, p.roles).length]));
  if (!me) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Acting as ${me.name}. Switch role`} style={styles.pill}>
        <Avatar name={me.name} size={26} />
        {!compact ? (
          <View style={{ maxWidth: 150 }}>
            <Text style={styles.small}>ACTING AS</Text>
            <Text style={styles.name} numberOfLines={1}>{me.name}</Text>
          </View>
        ) : null}
        <Icon name="chevronDown" size={14} color={palette.text2} />
      </Pressable>
      <DetailDrawer visible={open} title="Switch role" onClose={() => setOpen(false)}>
        <Text style={styles.help}>Demo accounts need no password. Each role has its own identity, so maker and checker are always different people.</Text>
        {PERSONAS.map((p) => {
          const on = p.id === me.id;
          const n = counts[p.id] ?? 0;
          return (
            <Pressable
              key={p.id}
              onPress={() => { actAs(p.id); setOpen(false); }}
              accessibilityRole="button"
              accessibilityLabel={`Act as ${p.name}`}
              style={[styles.row, on && styles.rowOn]}
            >
              <View style={styles.ico}><Icon name={p.icon} size={16} color={palette.tint} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowT}>{p.name}</Text>
                <Text style={styles.rowS}>{p.blurb}</Text>
              </View>
              {n > 0 ? <View style={styles.badge}><Text style={styles.badgeT}>{n}</Text></View> : null}
              {on ? <Icon name="check" size={16} color={palette.tint} strokeWidth={2.4} /> : null}
            </Pressable>
          );
        })}
      </DetailDrawer>
    </>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 8, paddingRight: 12, borderRadius: radius.pill, backgroundColor: palette.tintSoft, borderWidth: 1, borderColor: palette.tintBorder, cursor: 'pointer' } as never,
  small: { fontSize: 9, fontWeight: '800', color: palette.tintPressed, letterSpacing: 0.8, fontFamily: fontStack },
  name: { ...type.footnote, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  help: { ...type.footnote, color: palette.text2, fontFamily: fontStack, marginBottom: 10 } as never,
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent', cursor: 'pointer' } as never,
  rowOn: { backgroundColor: palette.tintSoft, borderColor: palette.tintBorder },
  ico: { width: 32, height: 32, borderRadius: 10, backgroundColor: palette.cardMuted, alignItems: 'center', justifyContent: 'center' },
  rowT: { ...type.footnote, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  rowS: { ...type.caption1, color: palette.text2, fontFamily: fontStack } as never,
  badge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeT: { fontSize: 11, fontWeight: '800', color: '#fff', fontFamily: fontStack },
});
