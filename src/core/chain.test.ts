import { describe, expect, it } from 'vitest';
import {
  createHandoverPackage,
  mergePackages,
  validateSample,
  validateWorkspace,
} from './chain';
import { PACKAGE_A_ID, PACKAGE_B_ID, seedPackages, seedWorkspace } from '../data/seed';
import type { TransferRecord, Workspace } from './types';

function cloneWorkspace(workspace: Workspace): Workspace {
  return structuredClone(workspace);
}

describe('sample chain validation', () => {
  it('classifies gaps and same-moment custodians in the seed workspace', () => {
    const result = validateWorkspace(seedWorkspace);
    const sample2402 = result.sampleValidations['S-2402'];
    const sample2403 = result.sampleValidations['S-2403'];

    expect(sample2402.conflicts.some((item) => item.kind === 'missing_handover')).toBe(true);
    expect(
      sample2403.conflicts.some(
        (item) => item.kind === 'custody_overlap' && item.title.includes('同一时刻'),
      ),
    ).toBe(true);
    expect(result.stats.sampleCount).toBe(5);
    expect(result.stats.recordCount).toBe(13);
    expect(result.stats.criticalCount).toBeGreaterThan(0);
  });

  it('revalidates every downstream record after a middle handover changes', () => {
    const workspace = cloneWorkspace(seedWorkspace);
    const before = validateHospitalSample(workspace);
    expect(before.conflicts).toHaveLength(0);

    const middle = workspace.records.find((record) => record.id === 'R-2401-02');
    expect(middle).toBeDefined();
    middle!.occurredAt = '2026-11-21T09:00:00+08:00';
    middle!.sequence = 2;
    middle!.updatedAt = '2026-12-02T10:00:00+08:00';

    const after = validateHospitalSample(workspace);
    const orderConflict = after.conflicts.find((item) => item.kind === 'time_order');
    expect(orderConflict).toBeDefined();
    expect(orderConflict?.recordIds).toEqual(['R-2401-02', 'R-2401-03']);

    const downstream = workspace.records
      .filter((record) => record.sampleId === 'S-2401' && record.sequence >= 2)
      .sort((a, b) => a.sequence - b.sequence);
    expect(downstream.every((record) => Boolean(after.audit[record.id]))).toBe(true);
    expect(after.status).toBe('critical');
  });

  it('puts a cross-package custody overlap into the merge conflict list', () => {
    const first = seedPackages.find((item) => item.id === PACKAGE_A_ID);
    const second = seedPackages.find((item) => item.id === PACKAGE_B_ID);
    expect(first).toBeDefined();
    expect(second).toBeDefined();

    const merged = mergePackages(first!, second!, new Date('2026-12-02T10:00:00+08:00'));
    const overlaps = merged.validation.conflicts.filter(
      (item) => item.kind === 'custody_overlap',
    );
    expect(overlaps.length).toBeGreaterThan(0);
    expect(overlaps[0].sourcePackageIds).toEqual([PACKAGE_A_ID, PACKAGE_B_ID]);
    expect(overlaps[0].message).toContain('同时持有');
    expect(merged.package.parentPackageIds).toEqual([PACKAGE_A_ID, PACKAGE_B_ID]);
    expect(merged.package.integrity.criticalCount).toBeGreaterThan(0);
  });

  it('creates a self-contained package snapshot for export', () => {
    const sample = seedWorkspace.samples[0];
    const sampleRecords = seedWorkspace.records.filter(
      (record) => record.sampleId === sample.id,
    );
    const output = createHandoverPackage([sample], sampleRecords, {
      name: '冻存血浆移交包',
      now: new Date('2026-12-02T10:00:00+08:00'),
    });

    expect(output.schema).toBe('sample-chain-package/v1');
    expect(output.sampleIds).toEqual(['S-2401']);
    expect(output.records).toHaveLength(3);
    expect(output.integrity.sampleCount).toBe(1);
    expect(Date.parse(output.coverage.start)).toBe(Date.parse(sample.collectedAt));
  });

  it('does not treat a locally appended handover as a cross-package overlap', () => {
    const sample = seedWorkspace.samples[0];
    const packageRecords = seedWorkspace.records.filter(
      (record) => record.sampleId === sample.id,
    );
    const appended: TransferRecord = {
      id: 'R-LOCAL-01',
      sampleId: sample.id,
      sequence: 4,
      custodian: '陆遥',
      organization: '本地复核台',
      occurredAt: '2026-11-20T10:00:00+08:00',
      location: '本地复核区',
      status: 'verified',
      note: '',
      sourcePackageId: 'local-workspace',
      updatedAt: '2026-12-02T10:00:00+08:00',
    };

    const result = validateSample(sample, [...packageRecords, appended]);
    expect(result.conflicts.some((item) => item.kind === 'custody_overlap')).toBe(false);
  });
});

function validateHospitalSample(workspace: Workspace) {
  const sample = workspace.samples.find((item) => item.id === 'S-2401');
  if (!sample) throw new Error('Sample S-2401 is missing');
  return validateSample(
    sample,
    workspace.records.filter((record: TransferRecord) => record.sampleId === sample.id),
  );
}
