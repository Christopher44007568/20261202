const STATUS_LABELS: Record<string, string> = {
  pending: '待处理',
  in_progress: '进行中',
  closed: '已关闭',
  conflicted: '冲突待裁决'
};

const PRIORITY_LABELS: Record<string, string> = {
  low: '低优先级',
  normal: '普通',
  high: '高优先级'
};

const RECORD_LABELS: Record<string, string> = {
  dispatch: '派发',
  progress: '进展',
  close: '关闭',
  handover: '交接'
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function priorityLabel(priority: string): string {
  return PRIORITY_LABELS[priority] ?? priority;
}

export function recordLabel(type: string): string {
  return RECORD_LABELS[type] ?? type;
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}
