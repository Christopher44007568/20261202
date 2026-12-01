import { describe, expect, it } from 'vitest';
import { recomputeAffected } from '../src/derived.js';
import { EMPTY, type FieldMap } from '../src/model.js';

const val = (v: string | number | boolean) => ({ kind: 'value', value: v }) as const;

describe('派生字段依赖引擎', () => {
  it('修改采集时间只重算 durationMin 与 overLimit', () => {
    const fields: FieldMap = {
      objectId: val('OBJ-1'),
      location: val('上海'),
      collectedAt: val('2026-12-02T08:00'),
      processedAt: val('2026-12-02T09:30'),
    };
    const before = JSON.stringify({ objectId: fields.objectId, location: fields.location });
    const affected = recomputeAffected(fields, ['collectedAt']);
    expect(affected).toEqual(['durationMin', 'overLimit']);
    expect(fields.durationMin).toEqual(val(90));
    expect(fields.overLimit).toEqual(val(false));
    expect(JSON.stringify({ objectId: fields.objectId, location: fields.location })).toBe(before);
  });

  it('修改与派生无关的字段不触发任何重算', () => {
    const fields: FieldMap = { durationMin: val(90) };
    expect(recomputeAffected(fields, ['location'])).toEqual([]);
    expect(fields.durationMin).toEqual(val(90));
  });

  it('真实零值参与计算：时间为同一时刻时长为 0 而非空', () => {
    const fields: FieldMap = {
      collectedAt: val('2026-12-02T08:00'),
      processedAt: val('2026-12-02T08:00'),
    };
    recomputeAffected(fields, ['collectedAt']);
    expect(fields.durationMin).toEqual(val(0));
    expect(fields.overLimit).toEqual(val(false));
  });

  it('空值依赖产生空结果，异常值沿依赖链传播', () => {
    const fields: FieldMap = {
      collectedAt: EMPTY,
      processedAt: val('2026-12-02T09:00'),
    };
    recomputeAffected(fields, ['processedAt']);
    expect(fields.durationMin).toEqual(EMPTY);
    expect(fields.overLimit).toEqual(EMPTY);

    fields.collectedAt = { kind: 'exception', reason: '设备时钟故障' };
    recomputeAffected(fields, ['collectedAt']);
    expect(fields.durationMin?.kind).toBe('exception');
    expect(fields.overLimit?.kind).toBe('exception');
  });

  it('超窗判定：超过 120 分钟为 true', () => {
    const fields: FieldMap = {
      collectedAt: val('2026-12-02T08:00'),
      processedAt: val('2026-12-02T10:30'),
    };
    recomputeAffected(fields, ['processedAt']);
    expect(fields.durationMin).toEqual(val(150));
    expect(fields.overLimit).toEqual(val(true));
  });
});
