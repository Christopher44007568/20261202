import type { RecorderState } from "./models";

export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function formatDateTime(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function downloadText(filename: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function safeFilename(value: string): string {
  const normalized = value
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 48);
  return normalized || "repro-session";
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function replayPayload(state: RecorderState, elapsedMs: number): string {
  const events = [...state.events].sort((a, b) => a.atMs - b.atMs);
  const exportedAt = Date.now();

  return JSON.stringify(
    {
      format: "stepwise.offline-repro",
      version: 1,
      exportedAt: new Date(exportedAt).toISOString(),
      session: {
        id: state.sessionId,
        title: state.title.trim() || "未命名缺陷",
        createdAt: new Date(state.createdAt).toISOString(),
        recordedDurationMs: Math.floor(elapsedMs),
        recordedDuration: formatClock(elapsedMs),
        statusAtExport: state.status,
      },
      replay: {
        clock: "relative",
        origin: "session-start",
        durationMs: Math.floor(elapsedMs),
        events: events.map((event) => ({
          sequence: event.sequence,
          atMs: event.atMs,
          at: formatClock(event.atMs),
          type: "recorded-step",
          wasPaused: event.wasPaused,
          recordedAt: new Date(event.recordedAt).toISOString(),
          action: event.action,
          expected: event.expected,
          actual: event.actual,
          outcome: event.outcome,
          screenshots: event.screenshots.map((shot) => ({
            id: shot.id,
            name: shot.name,
            kind: shot.kind,
            src: shot.url,
            addedAt: new Date(shot.addedAt).toISOString(),
          })),
        })),
      },
    },
    null,
    2,
  );
}
