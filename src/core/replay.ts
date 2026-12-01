import type { SessionEvent } from './types';

export type ReplayPhase = 'idle' | 'playing' | 'paused' | 'finished';

export interface ReplaySnapshot {
  phase: ReplayPhase;
  /** Virtual replay head position in ms. */
  positionMs: number;
  /** Index of the last event at or before positionMs; -1 before the first. */
  cursorIndex: number;
  /** Events at or before positionMs, in original order. */
  visibleEvents: SessionEvent[];
  /** Events strictly after positionMs — preserved, never destroyed. */
  upcomingEvents: SessionEvent[];
}

/**
 * Drives a replay over an immutable event list. The head position advances
 * only while playing; seeking only moves the cursor and never mutates the
 * underlying events, so events recorded after a seek remain intact.
 */
export class ReplayPlayer {
  private events: SessionEvent[];
  private positionMs: number;
  /** seq of the event explicitly selected by seek/step; null for free time seeks. */
  private pinnedSeq: number | null = null;
  private phase: ReplayPhase = 'idle';
  private lastTickWall: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private speed = 1;

  constructor(
    events: SessionEvent[],
    private readonly onChange: (snapshot: ReplaySnapshot) => void,
    private readonly getWallNow: () => number = () => Date.now(),
  ) {
    this.events = [...events].sort((a, b) => a.seq - b.seq);
    this.positionMs = 0;
  }

  getSnapshot(): ReplaySnapshot {
    const cursorIndex = this.cursorFor(this.positionMs, this.pinnedSeq);
    return {
      phase: this.phase,
      positionMs: this.positionMs,
      cursorIndex,
      visibleEvents: this.events.slice(0, cursorIndex + 1),
      upcomingEvents: this.events.slice(cursorIndex + 1),
    };
  }

  get durationMs(): number {
    if (this.events.length === 0) {
      return 0;
    }
    return this.events[this.events.length - 1]!.clockMs;
  }

  get currentSpeed(): number {
    return this.speed;
  }

  /** Replace the backing list without resetting the head position. */
  setEvents(events: SessionEvent[]): void {
    this.events = [...events].sort((a, b) => a.seq - b.seq);
    this.emit();
  }

  play(): void {
    if (this.phase === 'playing' || this.events.length === 0) {
      return;
    }
    if (this.phase === 'finished') {
      this.positionMs = this.events[0]?.clockMs ?? 0;
    }
    this.phase = 'playing';
    this.lastTickWall = this.getWallNow();
    this.timer = setInterval(() => this.tick(), 50);
    this.emit();
  }

  pause(): void {
    if (this.phase !== 'playing') {
      return;
    }
    this.tick();
    this.phase = 'paused';
    this.stopTimer();
    this.emit();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  /** Jump to event `index` (clamped) and pause there. */
  seekToEvent(index: number): void {
    if (this.events.length === 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(index, this.events.length - 1));
    this.pauseInternal();
    const target = this.events[clamped]!;
    this.positionMs = target.clockMs;
    this.pinnedSeq = target.seq;
    this.phase = 'paused';
    this.emit();
  }

  /** Jump to the event with the given monotonic seq; no-op when absent. */
  seekToSeq(seq: number): void {
    const index = this.events.findIndex((event) => event.seq === seq);
    if (index >= 0) {
      this.seekToEvent(index);
    }
  }

  /** Jump to an arbitrary virtual time and pause there. */
  seekToTime(positionMs: number): void {
    this.pauseInternal();
    this.positionMs = Math.max(0, Math.min(positionMs, this.durationMs));
    this.pinnedSeq = null;
    this.phase = 'paused';
    this.emit();
  }

  /** Move one event forward and pause. */
  stepForward(): void {
    const next = this.cursorFor(this.positionMs, this.pinnedSeq) + 1;
    if (next < this.events.length) {
      this.seekToEvent(next);
    }
  }

  /** Move one event backward and pause. */
  stepBackward(): void {
    const current = this.cursorFor(this.positionMs, this.pinnedSeq);
    if (current < 0) {
      return;
    }
    const target = this.positionMs > this.events[current]?.clockMs! ? current : current - 1;
    if (target >= 0) {
      this.seekToEvent(target);
    }
  }

  reset(): void {
    this.stopTimer();
    this.phase = 'idle';
    this.positionMs = 0;
    this.pinnedSeq = null;
    this.emit();
  }

  destroy(): void {
    this.stopTimer();
  }

  private tick(): void {
    const now = this.getWallNow();
    if (this.lastTickWall !== null) {
      this.positionMs += (now - this.lastTickWall) * this.speed;
    }
    this.lastTickWall = now;
    if (this.pinnedSeq !== null) {
      const pinnedIndex = this.events.findIndex((event) => event.seq === this.pinnedSeq);
      if (pinnedIndex >= 0 && this.positionMs > this.events[pinnedIndex]!.clockMs) {
        this.pinnedSeq = null;
      }
    }
    if (this.positionMs >= this.durationMs) {
      this.positionMs = this.durationMs;
      this.phase = 'finished';
      this.stopTimer();
    }
    this.emit();
  }

  private cursorFor(positionMs: number, pinnedSeq: number | null): number {
    if (pinnedSeq !== null) {
      const pinnedIndex = this.events.findIndex((event) => event.seq === pinnedSeq);
      if (pinnedIndex >= 0 && this.events[pinnedIndex]!.clockMs <= positionMs) {
        return pinnedIndex;
      }
    }
    let index = -1;
    for (let i = 0; i < this.events.length; i += 1) {
      const event = this.events[i]!;
      if (event.clockMs < positionMs) {
        index = i;
      } else {
        break;
      }
    }
    if (index === -1 && this.events[0]?.clockMs === positionMs && positionMs > 0) {
      index = 0;
    }
    if (
      this.phase !== 'idle' &&
      positionMs >= this.durationMs &&
      this.events.length > 0 &&
      index < this.events.length - 1
    ) {
      index = this.events.length - 1;
    }
    return index;
  }

  private pauseInternal(): void {
    this.stopTimer();
    this.lastTickWall = null;
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastTickWall = null;
  }

  private emit(): void {
    this.onChange(this.getSnapshot());
  }
}
