import type { Priority, ReviewStatus } from '../types';

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: '待审阅',
  'in-review': '审阅中',
  approved: '已通过',
  rejected: '已拒绝',
  'changes-requested': '需修改',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export function formatTime(iso: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}
