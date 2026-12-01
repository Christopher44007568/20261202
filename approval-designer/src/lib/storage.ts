import type { Graph, Sample } from './types';

const GRAPH_KEY = 'approval-designer:graph:v1';
const SAMPLES_KEY = 'approval-designer:samples:v1';

export function loadGraph(): Graph | null {
  try {
    const raw = localStorage.getItem(GRAPH_KEY);
    return raw ? (JSON.parse(raw) as Graph) : null;
  } catch {
    return null;
  }
}

export function saveGraph(graph: Graph): void {
  localStorage.setItem(GRAPH_KEY, JSON.stringify(graph));
}

export function loadSamples(): Sample[] | null {
  try {
    const raw = localStorage.getItem(SAMPLES_KEY);
    return raw ? (JSON.parse(raw) as Sample[]) : null;
  } catch {
    return null;
  }
}

export function saveSamples(samples: Sample[]): void {
  localStorage.setItem(SAMPLES_KEY, JSON.stringify(samples));
}

export function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
