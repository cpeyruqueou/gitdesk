// AI-generated
export const basename = (p: string) => p.replace(/[\/]+$/, '').split(/[\/]/).pop() || p;
export const short = (sha: string) => sha.slice(0, 7);

const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const dtf = new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(ms: number, relative: boolean): string {
  if (!relative) return dtf.format(ms);
  const diff = (ms - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'à l\'instant';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), 'day');
  return dtf.format(ms);
}
export const fullDate = (ms: number) => dtf.format(ms);

export const STATUS_LABEL: Record<string, string> = {
  M: 'Modifié', A: 'Ajouté', D: 'Supprimé', R: 'Renommé', C: 'Copié', T: 'Type modifié', '?': 'Non suivi', U: 'Conflit',
};

export function statusClass(s: string) {
  if (s.length === 2 || s === 'U') return 'st-conflict';
  return ({ M: 'st-mod', A: 'st-add', D: 'st-del', R: 'st-ren', C: 'st-ren', '?': 'st-new', T: 'st-mod' } as Record<string, string>)[s] ?? 'st-mod';
}
export function statusLetter(s: string) {
  if (s.length === 2) return '!';
  return s === '?' ? '?' : s;
}

export function copy(text: string) {
  navigator.clipboard.writeText(text).catch(() => undefined);
}
