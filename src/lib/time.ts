const TIME_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const SHORT_TIME_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});

export function localDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateKey: string): Date {
  const [year = 1970, month = 1, day = 1] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function safeDurationMs(later: number, earlier: number): number {
  if (!Number.isFinite(later) || !Number.isFinite(earlier)) return 0;
  return Math.max(0, later - earlier);
}

export function formatDuration(ms: number): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

export function formatCompactDuration(ms: number): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalMinutes = Math.round(safeMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes} 分钟`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} 小时` : `${hours} 小时 ${minutes} 分`;
}

export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return TIME_FORMATTER.format(date);
}

export function formatShortClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return SHORT_TIME_FORMATTER.format(date);
}

export function formatDateLabel(dateKey: string): string {
  return DATE_FORMATTER.format(parseLocalDate(dateKey));
}

export function formatWeekday(dateKey: string): string {
  return new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(
    parseLocalDate(dateKey),
  );
}

export function toDateTimeInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '09:00';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function combineDateAndTime(dateKey: string, time: string): string {
  const [year = 1970, month = 1, day = 1] = dateKey.split('-').map(Number);
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes, seconds, 0).toISOString();
}

export function minutesBetween(later: number, earlier: number): number {
  return Math.floor(safeDurationMs(later, earlier) / 60000);
}

export function addDays(dateKey: string, amount: number): string {
  const date = parseLocalDate(dateKey);
  date.setDate(date.getDate() + amount);
  return localDate(date);
}

export function isSameLocalDay(iso: string, dateKey: string): boolean {
  return localDate(new Date(iso)) === dateKey;
}
