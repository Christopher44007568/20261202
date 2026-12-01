import type { EventDraft, ObservationEvent } from '../types';
import { createSeedEvents } from '../data/seed';
import { localDate } from './time';

const STORAGE_KEY = 'dimai-observation-day-v1';
const ROLLBACK_THRESHOLD_MS = 2_000;

interface PersistedState {
  version: 1;
  clockFloor: number;
  lastSeenAt: number;
  events: ObservationEvent[];
}

export class ObservationStore extends EventTarget {
  private state: PersistedState;
  private rollbackDetected = false;

  constructor() {
    super();
    this.state = this.load();
    this.markClockSeen();
  }

  get events(): ObservationEvent[] {
    return [...this.state.events];
  }

  get clockWasAdjusted(): boolean {
    return this.rollbackDetected;
  }

  eventsForDate(date: string): ObservationEvent[] {
    return this.state.events.filter((event) => event.date === date);
  }

  availableDates(): string[] {
    const dates = new Set(this.state.events.map((event) => event.date));
    dates.add(localDate(new Date(this.safeNow())));
    return [...dates].sort((a, b) => b.localeCompare(a));
  }

  safeNow(): number {
    const wallNow = Date.now();
    if (wallNow < this.state.clockFloor - ROLLBACK_THRESHOLD_MS) {
      this.rollbackDetected = true;
    }
    const safe = Math.max(wallNow, this.state.clockFloor);
    if (safe > this.state.clockFloor) {
      this.state.clockFloor = safe;
      this.persist();
    }
    this.markClockSeen(wallNow);
    return safe;
  }

  addEvent(date: string, draft: EventDraft): ObservationEvent {
    const safeNowMs = this.safeNow();
    const latest = this.latestForDate(date);
    const latestMs = latest ? new Date(latest.occurredAt).getTime() : 0;
    const requestedMs = new Date(draft.occurredAt).getTime();
    const occurredMs = Math.max(
      Number.isFinite(requestedMs) ? requestedMs : safeNowMs,
      latestMs + (latest ? 1_000 : 0),
    );
    const recordedAt = new Date(
      Math.max(safeNowMs, latest ? new Date(latest.recordedAt).getTime() + 1 : 0),
    ).toISOString();

    const event: ObservationEvent = {
      ...draft,
      id: this.newId(),
      date,
      occurredAt: new Date(occurredMs).toISOString(),
      recordedAt,
    };

    this.state.events.push(event);
    this.commit();
    return event;
  }

  updateEvent(id: string, date: string, draft: EventDraft): ObservationEvent | null {
    const index = this.state.events.findIndex((event) => event.id === id);
    const existing = this.state.events[index];
    if (!existing) return null;

    const occurredMs = new Date(draft.occurredAt).getTime();
    const updated: ObservationEvent = {
      ...existing,
      ...draft,
      date,
      occurredAt: new Date(
        Number.isFinite(occurredMs)
          ? occurredMs
          : new Date(existing.occurredAt).getTime(),
      ).toISOString(),
      recordedAt: new Date(this.safeNow()).toISOString(),
    };
    this.state.events[index] = updated;
    this.commit();
    return updated;
  }

  deleteEvent(id: string): boolean {
    const nextEvents = this.state.events.filter((event) => event.id !== id);
    if (nextEvents.length === this.state.events.length) return false;
    this.state.events = nextEvents;
    this.commit();
    return true;
  }

  resetToSeed(): void {
    const now = new Date(this.safeNow());
    this.state.events = createSeedEvents(now);
    this.commit();
  }

  private latestForDate(date: string): ObservationEvent | undefined {
    return this.eventsForDate(date).sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    )[0];
  }

  private newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return `event-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  private markClockSeen(wallNow = Date.now()): void {
    if (wallNow > this.state.lastSeenAt) {
      this.state.lastSeenAt = wallNow;
      this.persist();
    }
  }

  private load(): PersistedState {
    const fallback: PersistedState = {
      version: 1,
      clockFloor: Date.now(),
      lastSeenAt: Date.now(),
      events: createSeedEvents(new Date()),
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
        return fallback;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (!Array.isArray(parsed.events)) return fallback;
      const wallNow = Date.now();
      const clockFloor = Math.max(
        Number(parsed.clockFloor) || 0,
        Number(parsed.lastSeenAt) || 0,
        wallNow,
      );
      return {
        version: 1,
        clockFloor,
        lastSeenAt: Number(parsed.lastSeenAt) || wallNow,
        events: parsed.events as ObservationEvent[],
      };
    } catch {
      return fallback;
    }
  }

  private commit(): void {
    this.persist();
    this.dispatchEvent(new CustomEvent('change'));
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // In-memory operation remains available when storage is unavailable.
    }
  }
}
