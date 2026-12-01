import { describe, expect, it } from 'vitest';
import {
  applyStepAction,
  createSeedState,
  resolveConflict,
  saveNote,
} from '../src/domain';

const NOW = new Date('2026-12-02T02:00:00.000Z');

describe('execution log domain', () => {
  it('records start, pause and completion as separate timeline events', () => {
    const initial = createSeedState(NOW);
    const started = applyStepAction(
      initial,
      'treatment',
      'start',
      '标签页 A',
      '',
      '2026-12-02T02:01:00.000Z',
    );
    expect(started.result.ok).toBe(true);
    expect(started.state?.steps.treatment.status).toBe('running');
    expect(started.state?.steps.treatment.events.at(-1)?.kind).toBe('started');

    const paused = applyStepAction(
      started.state!,
      'treatment',
      'pause',
      '标签页 B',
      '',
      '2026-12-02T02:03:00.000Z',
    );
    expect(paused.state?.steps.treatment.status).toBe('paused');

    const completed = applyStepAction(
      paused.state!,
      'treatment',
      'complete',
      '标签页 A',
      '',
      '2026-12-02T02:04:00.000Z',
    );
    expect(completed.state?.steps.treatment.status).toBe('completed');
    expect(completed.state?.steps.treatment.events.map((event) => event.kind)).toEqual([
      'started',
      'paused',
      'completed',
    ]);
  });

  it('rejects completion before a step has started', () => {
    const result = applyStepAction(
      createSeedState(NOW),
      'observe',
      'complete',
      '标签页 A',
    );
    expect(result.result.ok).toBe(false);
    expect(result.result.error).toContain('开始');
  });

  it('keeps deviation notes in the step timeline without changing status', () => {
    const result = applyStepAction(
      createSeedState(NOW),
      'treatment',
      'deviation',
      '标签页 A',
      '光照计时器延迟 40 秒，已手动校正。',
      '2026-12-02T02:05:00.000Z',
    );
    expect(result.result.ok).toBe(true);
    expect(result.state?.steps.treatment.status).toBe('pending');
    expect(result.state?.steps.treatment.events.at(-1)?.note).toContain('延迟');
  });

  it('creates a durable conflict instead of overwriting a newer note revision', () => {
    const initial = createSeedState(NOW);
    const firstSave = saveNote(
      initial,
      'prepare',
      '标签页 A 的备注',
      1,
      '标签页 A',
      '2026-12-02T02:06:00.000Z',
    );
    expect(firstSave.result.outcome).toBe('saved');

    const staleSave = saveNote(
      firstSave.state!,
      'prepare',
      '标签页 B 的备注',
      1,
      '标签页 B',
      '2026-12-02T02:07:00.000Z',
    );
    expect(staleSave.result.outcome).toBe('conflict');
    expect(staleSave.state?.notes.prepare.text).toBe('标签页 A 的备注');
    expect(staleSave.state?.conflicts).toHaveLength(1);
    expect(staleSave.state?.conflicts[0].draft.text).toBe('标签页 B 的备注');

    const refreshSnapshot = JSON.parse(
      JSON.stringify(staleSave.state),
    ) as typeof staleSave.state;
    expect(refreshSnapshot?.conflicts).toHaveLength(1);
    expect(refreshSnapshot?.conflicts[0].status).toBe('unresolved');
  });

  it('requires an explicit resolution before removing a conflict', () => {
    const initial = createSeedState(NOW);
    const first = saveNote(
      initial,
      'prepare',
      '已保存版本',
      1,
      '标签页 A',
      '2026-12-02T02:06:00.000Z',
    );
    const second = saveNote(
      first.state!,
      'prepare',
      '草稿版本',
      1,
      '标签页 B',
      '2026-12-02T02:07:00.000Z',
    );
    const conflictId = second.result.conflictId!;
    const resolved = resolveConflict(
      second.state!,
      conflictId,
      'draft',
      '标签页 B',
      '2026-12-02T02:08:00.000Z',
    );

    expect(resolved.result.ok).toBe(true);
    expect(resolved.state?.conflicts).toHaveLength(0);
    expect(resolved.state?.notes.prepare.text).toBe('草稿版本');
    expect(resolved.state?.notes.prepare.revision).toBe(3);
  });
});
