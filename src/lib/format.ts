/** Number formatting shared by the screens. Values are currency units as given by the source. */
const IN = 'en-IN';

export const n0 = (v: number): string => (Number.isFinite(v) ? Math.round(v).toLocaleString(IN) : '-');
export const n2 = (v: number): string => (Number.isFinite(v) ? v.toLocaleString(IN, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-');
export const n4 = (v: number): string => (Number.isFinite(v) ? v.toLocaleString(IN, { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : '-');
export const pct = (v: number): string => `${n2(v)}%`;
export const signed = (v: number): string => `${v > 0 ? '+' : ''}${n2(v)}`;
export const kg = (v: number): string => `${n0(v)} kg`;
export const dateShort = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const dateTime = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${dateShort(iso)} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};
export const periodLabel = (p: string): string => {
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(p.slice(4, 6)) - 1] ?? p.slice(4, 6);
  return `${m} ${p.slice(0, 4)}`;
};

/** Relative time: "just now", "5m ago", "3h ago", "2d ago". */
export const ago = (iso: string, now: number = Date.now()): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
