export const DASHBOARD_PERIODS = Object.freeze([7, 14, 30, 90]);
const DAY_MS = 86400000;

// Continuous rolling 24-hour intervals, matching existing dashboard semantics.
export function salesWindows(now, days) {
  if (!DASHBOARD_PERIODS.includes(days)) throw new RangeError('Período no admitido');
  const endMs = new Date(now).getTime();
  const startMs = endMs - days * DAY_MS;
  const step = days <= 14 ? 1 : days === 30 ? 3 : 9;
  const format = new Intl.DateTimeFormat('es', { day:'numeric', month:'short' });
  return Array.from({length:Math.ceil(days/step)}, (_,index)=>{
    const start = new Date(startMs + index*step*DAY_MS);
    const end = new Date(Math.min(endMs, +start+step*DAY_MS));
    const last = new Date(+end-DAY_MS);
    const label = step === 1 ? format.format(start) : format.format(start)+' – '+format.format(last);
    return {start:start.toISOString(),end:end.toISOString(),label};
  });
}

export function appointmentTone(status) {
  return ({'Confirmada':'positive','Atendida':'positive','Pendiente':'warning',
    'Pendiente de reprogramación':'warning','Cancelada':'negative'})[status] || 'neutral';
}

export function formatDelta(current, previous) {
  const diff = current - previous;
  return (diff > 0 ? '+' : '') + diff;
}
