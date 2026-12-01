import type {
  DayView,
  EventRole,
  ObservationEvent,
  RoleSummary,
  TimelineEntry,
} from '../types';
import { ROLES } from '../types';
import { formatClock, safeDurationMs } from './time';

export function compareEvents(a: ObservationEvent, b: ObservationEvent): number {
  const occurredDelta =
    new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
  if (occurredDelta !== 0) return occurredDelta;
  const recordedDelta =
    new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime();
  if (recordedDelta !== 0) return recordedDelta;
  return a.id.localeCompare(b.id);
}

export function sortEvents(events: ObservationEvent[]): ObservationEvent[] {
  return [...events].sort(compareEvents);
}

function buildRoleSummaries(events: ObservationEvent[]): RoleSummary[] {
  const total = events.length;
  return ROLES.map((role: EventRole) => {
    const count = events.filter((event) => event.role === role).length;
    return {
      role,
      count,
      percent: total === 0 ? 0 : Math.round((count / total) * 100),
    };
  })
    .filter((summary) => summary.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function buildDayView(
  events: ObservationEvent[],
  date: string,
): DayView {
  const sorted = sortEvents(events.filter((event) => event.date === date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const startMs = first ? new Date(first.occurredAt).getTime() : 0;
  const endMs = last ? new Date(last.occurredAt).getTime() : 0;
  const totalDurationMs = sorted.length > 1 ? safeDurationMs(endMs, startMs) : 0;

  const entries: TimelineEntry[] = sorted.map((event, index) => ({
    event,
    number: index + 1,
    elapsedMs: safeDurationMs(new Date(event.occurredAt).getTime(), startMs),
    timeLabel: formatClock(event.occurredAt),
  }));

  return {
    date,
    entries,
    totalDurationMs,
    closedCount: sorted.filter((event) => event.followUpStatus === '已闭环').length,
    pendingCount: sorted.filter((event) => event.followUpStatus === '待跟进').length,
    reviewCount: sorted.filter((event) => event.followUpStatus === '需复盘').length,
    roleSummaries: buildRoleSummaries(sorted),
    startAt: first?.occurredAt ?? null,
    endAt: last?.occurredAt ?? null,
  };
}

export function nextSequenceTime(events: ObservationEvent[], fallbackIso: string): string {
  const sorted = sortEvents(events);
  const last = sorted[sorted.length - 1];
  if (!last) return fallbackIso;
  const lastMs = new Date(last.occurredAt).getTime();
  const fallbackMs = new Date(fallbackIso).getTime();
  return new Date(Math.max(fallbackMs, lastMs + 1000)).toISOString();
}

export function getReplayProgress(
  selectedIso: string,
  startIso: string | null,
  endIso: string | null,
): number {
  if (!startIso || !endIso) return 0;
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const selected = new Date(selectedIso).getTime();
  const span = safeDurationMs(end, start);
  if (span === 0) return 0;
  return Math.min(1, safeDurationMs(selected, start) / span);
}
