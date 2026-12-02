import type { FilterState, Priority, WorkItem } from '../types';

export const DEFAULT_FILTERS: FilterState = {
  text: '',
  statuses: [],
  priorities: [],
  tags: [],
  sortBy: 'updatedAt',
  sortDir: 'desc',
};

const PRIORITY_RANK: Record<Priority, number> = { low: 0, medium: 1, high: 2 };

export function filterItems(items: WorkItem[], filters: FilterState): WorkItem[] {
  const text = filters.text.trim().toLowerCase();
  const matched = items.filter((item) => {
    if (text) {
      const haystack = [item.title, item.author, item.notes, ...item.tags]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(text)) return false;
    }
    if (filters.statuses.length > 0 && !filters.statuses.includes(item.status)) {
      return false;
    }
    if (
      filters.priorities.length > 0 &&
      !filters.priorities.includes(item.priority)
    ) {
      return false;
    }
    if (filters.tags.length > 0 && !filters.tags.some((t) => item.tags.includes(t))) {
      return false;
    }
    return true;
  });

  const dir = filters.sortDir === 'asc' ? 1 : -1;
  return [...matched].sort((left, right) => {
    let cmp: number;
    if (filters.sortBy === 'title') {
      cmp = left.title.localeCompare(right.title);
    } else if (filters.sortBy === 'priority') {
      cmp = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
    } else {
      cmp = left.updatedAt.localeCompare(right.updatedAt);
    }
    return cmp * dir;
  });
}

export function collectTags(items: WorkItem[]): string[] {
  return [...new Set(items.flatMap((item) => item.tags))].sort();
}
