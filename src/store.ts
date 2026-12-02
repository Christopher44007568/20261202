import {
  emptyDraft,
  STORAGE_KEY,
  type Outcome,
  type RecorderState,
  type ReproEvent,
  type ScreenshotRef,
  type StepDraft,
} from "./models";
import { uid } from "./utils";

type DraftPatch = Partial<Pick<StepDraft, "action" | "expected" | "actual" | "outcome">>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeScreenshot(value: unknown, order: number): ScreenshotRef | null {
  if (!isRecord(value)) return null;
  const name = asString(value.name).trim();
  if (!name) return null;
  return {
    id: asString(value.id) || uid(`shot${order}`),
    name,
    kind: value.kind === "upload" ? "upload" : "reference",
    url: asString(value.url),
    addedAt: asNumber(value.addedAt, Date.now()),
  };
}

function sanitizeDraft(value: unknown): StepDraft {
  if (!isRecord(value)) return emptyDraft();
  const screenshots = Array.isArray(value.screenshots)
    ? value.screenshots
        .map((shot, index) => sanitizeScreenshot(shot, index))
        .filter((shot): shot is ScreenshotRef => shot !== null)
    : [];
  const outcome =
    value.outcome === "pass" || value.outcome === "observe" ? value.outcome : "fail";
  return {
    action: asString(value.action),
    expected: asString(value.expected),
    actual: asString(value.actual),
    outcome,
    screenshots,
  };
}

function sanitizeEvent(value: unknown, index: number): ReproEvent | null {
  if (!isRecord(value)) return null;
  const action = asString(value.action);
  if (!action.trim()) return null;
  const screenshots = Array.isArray(value.screenshots)
    ? value.screenshots
        .map((shot, shotIndex) => sanitizeScreenshot(shot, shotIndex))
        .filter((shot): shot is ScreenshotRef => shot !== null)
    : [];
  const outcome: Outcome =
    value.outcome === "pass" || value.outcome === "observe" ? value.outcome : "fail";
  return {
    id: asString(value.id) || uid("event"),
    sequence: asNumber(value.sequence, index + 1),
    atMs: Math.max(0, asNumber(value.atMs)),
    recordedAt: asNumber(value.recordedAt, Date.now()),
    wasPaused: value.wasPaused === true,
    action,
    expected: asString(value.expected),
    actual: asString(value.actual),
    outcome,
    screenshots,
  };
}

function newState(): RecorderState {
  const now = Date.now();
  return {
    version: 1,
    sessionId: uid("session"),
    title: "",
    createdAt: now,
    updatedAt: now,
    status: "recording",
    accumulatedMs: 0,
    runStartedAt: now,
    pausedAt: null,
    events: [],
    draft: emptyDraft(),
  };
}

function sanitizeState(value: unknown): RecorderState | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const now = Date.now();
  const status = value.status === "paused" ? "paused" : "recording";
  const accumulatedMs = Math.max(0, asNumber(value.accumulatedMs));
  const runStartedAt =
    status === "recording" ? asNumber(value.runStartedAt, now) : null;
  const events = Array.isArray(value.events)
    ? value.events
        .map((event, index) => sanitizeEvent(event, index))
        .filter((event): event is ReproEvent => event !== null)
        .sort((a, b) => a.atMs - b.atMs)
        .map((event, index) => ({ ...event, sequence: index + 1 }))
    : [];

  return {
    version: 1,
    sessionId: asString(value.sessionId) || uid("session"),
    title: asString(value.title),
    createdAt: asNumber(value.createdAt, now),
    updatedAt: asNumber(value.updatedAt, now),
    status,
    accumulatedMs,
    runStartedAt,
    pausedAt: status === "paused" ? asNumber(value.pausedAt, now) : null,
    events,
    draft: sanitizeDraft(value.draft),
  };
}

export class RecorderStore extends EventTarget {
  private state: RecorderState;
  private storageEnabled = true;
  readonly restored: boolean;
  readonly restoredDraft: boolean;

  constructor() {
    super();
    const loaded = this.read();
    this.restored = loaded !== null;
    this.state = loaded ?? newState();
    this.restoredDraft = loaded !== null && this.hasDraftContent(this.state.draft);
    this.persist();
  }

  get snapshot(): Readonly<RecorderState> {
    return this.state;
  }

  get storageAvailable(): boolean {
    return this.storageEnabled;
  }

  elapsedMs(now = Date.now()): number {
    if (this.state.status === "paused" || this.state.runStartedAt === null) {
      return this.state.accumulatedMs;
    }
    return this.state.accumulatedMs + Math.max(0, now - this.state.runStartedAt);
  }

  pause(): void {
    if (this.state.status === "paused") return;
    const now = Date.now();
    this.state.accumulatedMs = this.elapsedMs(now);
    this.state.runStartedAt = null;
    this.state.pausedAt = now;
    this.state.status = "paused";
    this.commit("status");
  }

  resume(): void {
    if (this.state.status === "recording") return;
    this.state.runStartedAt = Date.now();
    this.state.pausedAt = null;
    this.state.status = "recording";
    this.commit("status");
  }

  togglePause(): void {
    if (this.state.status === "recording") this.pause();
    else this.resume();
  }

  updateTitle(title: string): void {
    this.state.title = title;
    this.commit("title");
  }

  updateDraft(patch: DraftPatch): void {
    this.state.draft = { ...this.state.draft, ...patch };
    this.commit("draft");
  }

  addDraftScreenshot(screenshot: ScreenshotRef): void {
    this.state.draft = {
      ...this.state.draft,
      screenshots: [...this.state.draft.screenshots, screenshot],
    };
    this.commit("draft-screenshot");
  }

  removeDraftScreenshot(screenshotId: string): string | null {
    const removed = this.state.draft.screenshots.find((shot) => shot.id === screenshotId);
    if (!removed) return null;
    this.state.draft = {
      ...this.state.draft,
      screenshots: this.state.draft.screenshots.filter((shot) => shot.id !== screenshotId),
    };
    this.commit("draft-screenshot");
    return removed.name;
  }

  clearDraft(): void {
    this.state.draft = emptyDraft();
    this.commit("draft-clear");
  }

  submitDraft(): {
    ok: boolean;
    event?: ReproEvent;
    reason?: "empty-action";
  } {
    const action = this.state.draft.action.trim();
    if (!action) return { ok: false, reason: "empty-action" };

    const event: ReproEvent = {
      id: uid("event"),
      sequence: this.state.events.length + 1,
      atMs: Math.floor(this.elapsedMs()),
      recordedAt: Date.now(),
      wasPaused: this.state.status === "paused",
      action: this.state.draft.action,
      expected: this.state.draft.expected,
      actual: this.state.draft.actual,
      outcome: this.state.draft.outcome,
      screenshots: this.state.draft.screenshots.map((shot) => ({ ...shot })),
    };
    this.state.events = [...this.state.events, event];
    this.state.draft = emptyDraft();
    this.commit("event-add");
    return { ok: true, event };
  }

  removeEventScreenshot(eventId: string, screenshotId: string): string | null {
    const event = this.state.events.find((item) => item.id === eventId);
    if (!event) return null;
    const removed = event.screenshots.find((shot) => shot.id === screenshotId);
    if (!removed) return null;
    event.screenshots = event.screenshots.filter((shot) => shot.id !== screenshotId);
    this.commit("event-screenshot");
    return removed.name;
  }

  renameSession(): void {
    this.commit("rename");
  }

  private hasDraftContent(draft: StepDraft): boolean {
    return Boolean(
      draft.action || draft.expected || draft.actual || draft.screenshots.length,
    );
  }

  private read(): RecorderState | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return sanitizeState(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  private commit(reason: string): void {
    this.persist();
    this.dispatchEvent(new CustomEvent("change", { detail: { reason } }));
  }

  private persist(): void {
    this.state.updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      this.storageEnabled = true;
    } catch {
      this.storageEnabled = false;
      this.dispatchEvent(new CustomEvent("persist-error"));
    }
  }
}
