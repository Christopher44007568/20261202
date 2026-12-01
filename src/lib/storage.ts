import { normalizeProject } from './graph';
import type { DependencyProject } from './types';

const STORAGE_KEY = 'depmap.project.v1';

export function loadProject(): DependencyProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DependencyProject>;
    if (!parsed || !Array.isArray(parsed.nodes)) return null;
    return normalizeProject(parsed);
  } catch {
    return null;
  }
}

export function saveProject(project: DependencyProject): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

export function clearProject(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private browsing; the editor still works in memory.
  }
}

export function downloadText(fileName: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
