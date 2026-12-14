function parseCalendarDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return new Date(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  }
  const dateOnly = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnly) return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatMinutes(minutes) {
  if (!minutes) return 'Duración no disponible';
  return `${minutes} min`;
}

export function formatCurrency(value) {
  const number = Number(value || 0);
  return new Intl.NumberFormat('es-NI', {
    style: 'currency',
    currency: 'NIO',
  }).format(number);
}

export function formatDateLabel(value) {
  const date = parseCalendarDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('es-NI', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatTime(value) {
  if (!value) return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `${String(Math.trunc(value)).padStart(2, '0')}:00`;
  }
  if (typeof value === 'string') {
    const clockTime = value.match(/(?:^|T)(\d{1,2}):(\d{2})/);
    if (clockTime) return `${clockTime[1].padStart(2, '0')}:${clockTime[2]}`;
  }
  if (value instanceof Date) {
    return `${String(value.getUTCHours()).padStart(2, '0')}:${String(value.getUTCMinutes()).padStart(2, '0')}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}
