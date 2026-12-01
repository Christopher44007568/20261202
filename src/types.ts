export const ROLES = [
  '现场指挥',
  '安全评估',
  '搜索救援',
  '医疗救护',
  '通信保障',
  '后勤保障',
] as const;

export const CATEGORIES = [
  '指挥调度',
  '人员疏散',
  '搜索救援',
  '医疗救护',
  '通信保障',
  '安全警戒',
] as const;

export const FOLLOW_UP_STATUSES = ['待跟进', '已闭环', '需复盘'] as const;

export type EventRole = (typeof ROLES)[number];
export type EventCategory = (typeof CATEGORIES)[number];
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export interface ObservationEvent {
  id: string;
  date: string;
  occurredAt: string;
  recordedAt: string;
  title: string;
  detail: string;
  role: EventRole;
  category: EventCategory;
  conclusion: string;
  followUpStatus: FollowUpStatus;
}

export interface EventDraft {
  title: string;
  detail: string;
  role: EventRole;
  category: EventCategory;
  conclusion: string;
  followUpStatus: FollowUpStatus;
  occurredAt: string;
}

export interface TimelineEntry {
  event: ObservationEvent;
  number: number;
  elapsedMs: number;
  timeLabel: string;
}

export interface RoleSummary {
  role: EventRole;
  count: number;
  percent: number;
}

export interface DayView {
  date: string;
  entries: TimelineEntry[];
  totalDurationMs: number;
  closedCount: number;
  pendingCount: number;
  reviewCount: number;
  roleSummaries: RoleSummary[];
  startAt: string | null;
  endAt: string | null;
}
