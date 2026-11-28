// Odoo sends UTC instants (e.g. 2026-11-27T18:36:48.000Z). People read them in Mexico time.
const parts = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** dd/mm/yyyy hh:mm in Mexico City time; a plain date becomes dd/mm/yyyy; anything else is shown as received. */
export function mxDateTime(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
  const ms = /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value) ? Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`) : NaN;
  if (!Number.isFinite(ms)) return value;
  const p = Object.fromEntries(parts.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
