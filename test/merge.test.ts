import { describe, expect, it } from 'vitest';
import { mergeField, resolveConflict, stampLocal } from '../src/merge.js';
import { EMPTY, type FieldValue } from '../src/model.js';

const val = (v: string | number): FieldValue => ({ kind: 'value', value: v });

describe('多标签页字段级合并', () => {
  it('不同字段各自演进互不干扰', () => {
    const aLoc = stampLocal(undefined, val('上海'), 'tabA');
    const bCon = stampLocal(undefined, val('冻存管'), 'tabB');
    expect(mergeField('location', undefined, aLoc).kind).toBe('take-remote');
    expect(mergeField('container', undefined, bCon).kind).toBe('take-remote');
  });

  it('顺序覆盖：新版本直接采用', () => {
    const v1 = stampLocal(undefined, val('A'), 'tabA');
    const v2 = stampLocal(v1, val('B'), 'tabA');
    expect(mergeField('location', v1, v2).kind).toBe('take-remote');
    expect(mergeField('location', v2, v1).kind).toBe('keep-local');
  });

  it('同字段并发且值不同则冲突并保留双方值', () => {
    const a = stampLocal(undefined, val('上海'), 'tabA');
    const b = stampLocal(undefined, val('北京'), 'tabB');
    const r = mergeField('location', a, b);
    expect(r.kind).toBe('conflict');
    if (r.kind === 'conflict') {
      expect(r.conflict.local.value).toEqual(val('上海'));
      expect(r.conflict.remote.value).toEqual(val('北京'));
    }
  });

  it('同字段并发但值相同则自动合并版本向量', () => {
    const a = stampLocal(undefined, val('上海'), 'tabA');
    const b = stampLocal(undefined, val('上海'), 'tabB');
    const r = mergeField('location', a, b);
    expect(r.kind).toBe('merged');
    if (r.kind === 'merged') expect(r.state.vv).toEqual({ tabA: 1, tabB: 1 });
  });

  it('真实零值与空值是不同值，并发时同样冲突', () => {
    const zero = stampLocal(undefined, val(0), 'tabA');
    const empty = stampLocal(undefined, EMPTY, 'tabB');
    expect(mergeField('quantity', zero, empty).kind).toBe('conflict');
  });

  it('冲突解决后的版本覆盖冲突双方', () => {
    const a = stampLocal(undefined, val('上海'), 'tabA');
    const b = stampLocal(undefined, val('北京'), 'tabB');
    const r = mergeField('location', a, b);
    if (r.kind !== 'conflict') throw new Error('expected conflict');
    const resolved = resolveConflict(r.conflict, val('广州'), 'tabA');
    expect(mergeField('location', a, resolved).kind).toBe('take-remote');
    expect(mergeField('location', b, resolved).kind).toBe('take-remote');
  });
});
