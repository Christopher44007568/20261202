import { addSamples, addStratum } from './engine';
import { createId, createSessionId } from './ids';
import type { AppState, Investigator } from './types';

/** 构造一份可直接体验完整流程的演示数据 */
export function buildDemoState(): AppState {
  const now = Date.now();
  const investigators: Investigator[] = [
    { id: createId('inv'), name: '王敏', active: true },
    { id: createId('inv'), name: '李强', active: true },
    { id: createId('inv'), name: '赵雷', active: true },
    { id: createId('inv'), name: '陈静', active: true },
  ];

  let state: AppState = {
    investigators,
    strata: [],
    samples: [],
    conflicts: [],
    sessionId: createSessionId(),
  };

  const layers = [
    { name: '一线城市-高价值', quota: 6, prefix: 'A', count: 8 },
    { name: '一线城市-普通', quota: 8, prefix: 'B', count: 9 },
    { name: '县域市场', quota: 6, prefix: 'C', count: 7 },
  ] as const;

  for (const layer of layers) {
    const result = addStratum(state, layer.name, layer.quota);
    if (!result.data) continue;
    state = result.state;
    const stratumId = result.data.id;
    const inputs = Array.from({ length: layer.count }, (_, index) => ({
      code: `${layer.prefix}${String(index + 1).padStart(3, '0')}`,
      stratumId,
    }));
    state = addSamples(state, inputs, now).state;
  }
  return state;
}

export function emptyState(): AppState {
  return {
    investigators: [],
    strata: [],
    samples: [],
    conflicts: [],
    sessionId: createSessionId(),
  };
}
