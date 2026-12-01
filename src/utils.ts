import type {
  ChainNode,
  ConclusionState,
  EvidenceNode,
  EvidenceVersion,
  NodeKind,
} from './types';

export const NODE_LABELS: Record<NodeKind, string> = {
  event: '事件',
  evidence: '证据',
  hypothesis: '假设',
};

export const RELATION_LABELS = {
  causes: '导致',
  supports: '佐证',
  excludes: '排除',
} as const;

export const EVIDENCE_STATE_LABELS = {
  verified: '已核验',
  draft: '草稿',
  disputed: '有争议',
} as const;

export const CONCLUSION_LABELS: Record<ConclusionState, string> = {
  stable: '已证实',
  'pending-review': '待复核',
  unsupported: '证据不足',
  'temporal-conflict': '时间冲突',
  assumption: '依赖假设',
};

export function uid(prefix = 'id'): string {
  const value =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${value}`;
}

export function activeVersion(evidence: EvidenceNode): EvidenceVersion {
  return (
    evidence.versions.find((version) => version.id === evidence.activeVersionId) ??
    evidence.versions[0]
  );
}

export function nodeTime(node: ChainNode): string | null {
  if (node.kind === 'event' || node.kind === 'hypothesis') {
    return node.occurredAt;
  }
  return activeVersion(node)?.capturedAt ?? null;
}

export function formatTime(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
  },
): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
    ...options,
  }).format(new Date(value));
}

export function formatDate(value: string): string {
  return formatTime(value, {
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatDateTime(value: string): string {
  return formatTime(value, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFullCst(value: string): string {
  return `${formatTime(value, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })} CST`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}
