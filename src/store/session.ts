import { create } from 'zustand';
import type { Role } from '../lib/permissions';
import { PERSONAS, personaById, type Persona } from '../domain/personas';

export interface Session {
  uid: string | null;
  email: string | null;
  plantIds: string[];
  roles: Role[];
  plantId: string | null;
  period: string; // yyyymm
  /** Demo persona currently acting (null for a real Firebase login). */
  personaId: string | null;
  setSession: (s: Partial<Session>) => void;
  /** Enter or switch demo persona without a password. */
  actAs: (personaId: string) => void;
  signOut: () => void;
}

/** The month the demo works on: the client's September 2026 reports. */
const DEFAULT_PERIOD = '202609';

const fromPersona = (p: Persona): Partial<Session> => ({
  uid: p.uid, email: `${p.id}@demo.alleima.example`, roles: p.roles, personaId: p.id, plantIds: ['mehsana'], plantId: 'mehsana',
});

export const useSession = create<Session>((set) => ({
  uid: null,
  email: null,
  plantIds: ['mehsana'],
  roles: ['management'],
  plantId: 'mehsana',
  period: DEFAULT_PERIOD,
  personaId: null,
  setSession: (s) => set(s),
  actAs: (personaId) => {
    const p = personaById(personaId);
    if (p) set(fromPersona(p));
  },
  signOut: () => set({ uid: null, email: null, plantIds: [], roles: [], plantId: null, personaId: null }),
}));

export { PERSONAS };
