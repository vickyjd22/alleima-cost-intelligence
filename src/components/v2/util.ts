import { useToast } from '../Toast';
import type { Res } from '../../store/scenario';

/** Report the outcome of a store action: toast on success, the first reason on failure. */
export function useAct(): (res: Res, okMsg?: string) => boolean {
  const { show } = useToast();
  return (res, okMsg) => {
    if (res.ok) {
      if (okMsg) show(okMsg);
      return true;
    }
    show(res.errors[0] ?? 'Not allowed');
    return false;
  };
}

export const statusTone = (st: string): 'ok' | 'warn' | 'error' | 'info' | 'neutral' =>
  st === 'Approved' || st === 'Effective' || st === 'Completed' || st === 'Closed' ? 'ok'
    : st === 'Rejected' ? 'error' : st === 'InReview' || st === 'Released' || st === 'InProgress' ? 'info'
      : st === 'Withdrawn' || st === 'Superseded' ? 'neutral' : 'warn';
