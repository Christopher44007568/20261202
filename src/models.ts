export type SessionStatus = "recording" | "paused";
export type Outcome = "fail" | "pass" | "observe";
export type ScreenshotKind = "reference" | "upload";

export interface ScreenshotRef {
  id: string;
  name: string;
  kind: ScreenshotKind;
  url: string;
  addedAt: number;
}

export interface StepDraft {
  action: string;
  expected: string;
  actual: string;
  outcome: Outcome;
  screenshots: ScreenshotRef[];
}

export interface ReproEvent {
  id: string;
  sequence: number;
  atMs: number;
  recordedAt: number;
  wasPaused: boolean;
  action: string;
  expected: string;
  actual: string;
  outcome: Outcome;
  screenshots: ScreenshotRef[];
}

export interface RecorderState {
  version: 1;
  sessionId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  status: SessionStatus;
  accumulatedMs: number;
  runStartedAt: number | null;
  pausedAt: number | null;
  events: ReproEvent[];
  draft: StepDraft;
}

export const STORAGE_KEY = "stepwise-repro-recorder:v1";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  fail: "失败",
  pass: "通过",
  observe: "观察",
};

export function emptyDraft(): StepDraft {
  return {
    action: "",
    expected: "",
    actual: "",
    outcome: "fail",
    screenshots: [],
  };
}
