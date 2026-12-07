import { useSession } from './session';
import { personaById } from '../domain/personas';
import type { StoreActor } from './scenario';

/** The acting user as the store sees them (uid, display name, roles, title). */
export function useActor(): StoreActor {
  const { uid, roles, personaId, email } = useSession();
  const p = personaById(personaId);
  return {
    uid: uid ?? 'anonymous',
    name: p?.name ?? (email ?? 'User'),
    title: p?.title ?? 'User',
    roles: roles.length ? roles : [],
  };
}
