export type EventType =
  | 'task-start'
  | 'task-end'
  | 'observation'
  | 'failure'
  | 'note';

export const EVENT_TYPES: readonly EventType[] = [
  'task-start',
  'task-end',
  'observation',
  'failure',
  'note',
];

export type ClockStatus = 'running' | 'paused';

/**
 * Virtual session clock. Virtual time only advances while the clock is
 * running, so every paused interval is excluded from task timing.
 */
export interface ClockState {
  status: ClockStatus;
  /** Virtual time accumulated before the current running segment. */
  baseMs: number;
  /** Epoch wall time when the current running segment began; null when paused. */
  segmentStartWall: number | null;
}

export interface Participant {
  id: string;
  name: string;
  createdAt: string;
}

export interface SessionEvent {
  id: string;
  /** Monotonic insertion order, used to order events sharing one clockMs. */
  seq: number;
  /** Virtual session time when the event was recorded. */
  clockMs: number;
  /** Wall-clock timestamp for reference only; timing uses clockMs. */
  wallTime: string;
  /** Participant active when the event was recorded. */
  participantId: string;
  type: EventType;
  /** Task name for task-start / task-end events. */
  taskName?: string;
  /** Free-form content for observation / failure / note events. */
  text?: string;
}

export interface SessionState {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  participants: Participant[];
  activeParticipantId: string | null;
  events: SessionEvent[];
  clock: ClockState;
  /** Next value for the monotonic event sequence. */
  nextSeq: number;
}
