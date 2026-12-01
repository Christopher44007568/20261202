import type {
  ChainConflict,
  ConflictSeverity,
  HandoverPackage,
  MergeResult,
  RecordAudit,
  Sample,
  SampleValidation,
  TransferRecord,
  ValidationResult,
  Workspace,
} from './types';

const HOUR = 60 * 60 * 1000;

function stamp(iso: string): number {
  return new Date(iso).getTime();
}

function iso(value: number): string {
  return new Date(value).toISOString();
}

function conflictId(
  sampleId: string,
  kind: ChainConflict['kind'],
  recordIds: string[],
  extra = '',
): string {
  return [sampleId, kind, ...recordIds, extra].join(':');
}

function makeConflict(
  sample: Sample,
  kind: ChainConflict['kind'],
  severity: ConflictSeverity,
  records: TransferRecord[],
  title: string,
  message: string,
  options: {
    window?: ChainConflict['window'];
    extra?: string;
    sourcePackageIds?: string[];
  } = {},
): ChainConflict {
  const recordIds = records.map((record) => record.id);
  return {
    id: conflictId(sample.id, kind, recordIds, options.extra),
    kind,
    severity,
    sampleId: sample.id,
    sampleCode: sample.code,
    sampleName: sample.name,
    recordIds,
    sequenceNumbers: records.map((record) => record.sequence),
    title,
    message,
    window: options.window,
    sourcePackageIds:
      options.sourcePackageIds ??
      [...new Set(records.map((record) => record.sourcePackageId))],
  };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const groupKey = key(item);
    result.set(groupKey, [...(result.get(groupKey) ?? []), item]);
  }
  return result;
}

function sortChain(records: TransferRecord[]): TransferRecord[] {
  return [...records].sort(
    (a, b) => a.sequence - b.sequence || stamp(a.occurredAt) - stamp(b.occurredAt),
  );
}

function crossPackageConflicts(
  sample: Sample,
  records: TransferRecord[],
): ChainConflict[] {
  const byPackage = groupBy(
    records.filter(
      (record) => record.sourcePackageId && record.sourcePackageId !== 'local-workspace',
    ),
    (record) => record.sourcePackageId,
  );
  if (byPackage.size < 2) return [];

  const windows = new Map<string, Array<{ record: TransferRecord; end: number }>>();
  for (const [packageId, packageRecords] of byPackage) {
    const chronological = [...packageRecords].sort(
      (a, b) => stamp(a.occurredAt) - stamp(b.occurredAt),
    );
    windows.set(
      packageId,
      chronological.map((record, index) => ({
        record,
        end:
          index < chronological.length - 1
            ? stamp(chronological[index + 1].occurredAt)
            : stamp(record.occurredAt) + sample.maxCustodyHours * HOUR,
      })),
    );
  }

  const packageIds = [...windows.keys()];
  const conflicts: ChainConflict[] = [];
  for (let leftIndex = 0; leftIndex < packageIds.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < packageIds.length; rightIndex += 1) {
      const leftPackage = packageIds[leftIndex];
      const rightPackage = packageIds[rightIndex];
      for (const left of windows.get(leftPackage) ?? []) {
        for (const right of windows.get(rightPackage) ?? []) {
          if (left.record.custodian === right.record.custodian) continue;
          const start = Math.max(stamp(left.record.occurredAt), stamp(right.record.occurredAt));
          const end = Math.min(left.end, right.end);
          if (start >= end) continue;

          const window = { start: iso(start), end: iso(end) };
          conflicts.push(
            makeConflict(
              sample,
              'custody_overlap',
              'critical',
              [left.record, right.record],
              '同一时段出现多名保管人',
              `${left.record.custodian} 与 ${right.record.custodian} 在 ${formatRange(window)} 同时持有该样本，来源包 ${leftPackage} / ${rightPackage}。`,
              {
                window,
                extra: `${leftPackage}>${rightPackage}:${left.record.id}:${right.record.id}`,
                sourcePackageIds: [leftPackage, rightPackage],
              },
            ),
          );
        }
      }
    }
  }
  return conflicts;
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '无效时间';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  }).format(date);
}

export function formatFullDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '无效时间';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  }).format(date);
}

export function formatRange(window: ChainConflict['window']): string {
  if (!window) return '';
  return window.end
    ? `${formatDateTime(window.start)} — ${formatDateTime(window.end)}`
    : formatDateTime(window.start);
}

export function validateSample(
  sample: Sample,
  allRecords: TransferRecord[],
): SampleValidation {
  const records = sortChain(allRecords.filter((record) => record.sampleId === sample.id));
  const conflicts: ChainConflict[] = [];

  if (records.length === 0) {
    conflicts.push(
      makeConflict(
        sample,
        'missing_handover',
        'critical',
        [],
        '尚无交接记录',
        '样本已建档，但没有可追溯的保管交接。',
        { extra: 'empty' },
      ),
    );
  } else {
    const firstGap =
      stamp(records[0].occurredAt) -
      stamp(sample.collectedAt) -
      sample.maxCustodyHours * HOUR;
    if (firstGap > 0) {
      conflicts.push(
        makeConflict(
          sample,
          'missing_handover',
          'warning',
          [records[0]],
          '起始交接缺失',
          `采集后超过 ${sample.maxCustodyHours} 小时才出现首条交接记录。`,
          {
            window: {
              start: sample.collectedAt,
              end: records[0].occurredAt,
            },
            extra: 'first',
          },
        ),
      );
    }
  }

  for (let index = 1; index < records.length; index += 1) {
    const previous = records[index - 1];
    const current = records[index];
    const delta = stamp(current.occurredAt) - stamp(previous.occurredAt);

    if (delta < 0) {
      conflicts.push(
        makeConflict(
          sample,
          'time_order',
          'critical',
          [previous, current],
          '交接时间逆序',
          `第 ${current.sequence} 次交接早于第 ${previous.sequence} 次交接 ${Math.abs(delta) / HOUR > 24 ? `${(Math.abs(delta) / HOUR / 24).toFixed(1)} 天` : `${(Math.abs(delta) / HOUR).toFixed(1)} 小时`}。`,
          {
            window: {
              start: current.occurredAt,
              end: previous.occurredAt,
            },
            extra: 'order',
          },
        ),
      );
    } else if (delta > sample.maxCustodyHours * HOUR) {
      conflicts.push(
        makeConflict(
          sample,
          'missing_handover',
          'warning',
          [previous, current],
          '交接间隔超限',
          `两次交接间隔 ${(delta / HOUR).toFixed(1)} 小时，超过上限 ${sample.maxCustodyHours} 小时。`,
          {
            window: {
              start: previous.occurredAt,
              end: current.occurredAt,
            },
            extra: 'gap',
          },
        ),
      );
    }
  }

  const byMoment = groupBy(records, (record) => record.occurredAt);
  for (const momentRecords of byMoment.values()) {
    const custodians = new Set(momentRecords.map((record) => record.custodian));
    if (custodians.size > 1) {
      conflicts.push(
        makeConflict(
          sample,
          'custody_overlap',
          'critical',
          momentRecords,
          '同一时刻存在多名保管人',
          `${formatDateTime(momentRecords[0].occurredAt)} 同时记录了 ${[...custodians].join('、')} 的保管交接。`,
          {
            window: { start: momentRecords[0].occurredAt },
            extra: 'same-moment',
          },
        ),
      );
    } else if (momentRecords.length > 1) {
      conflicts.push(
        makeConflict(
          sample,
          'duplicate_record',
          'warning',
          momentRecords,
          '重复交接记录',
          `同一保管方在同一时刻存在 ${momentRecords.length} 条交接记录。`,
          {
            window: { start: momentRecords[0].occurredAt },
            extra: 'duplicate',
          },
        ),
      );
    }
  }

  conflicts.push(...crossPackageConflicts(sample, records));

  const audit: Record<string, RecordAudit> = {};
  for (const record of records) {
    audit[record.id] = { state: 'clear', conflictIds: [] };
  }
  for (const conflict of conflicts) {
    for (const recordId of conflict.recordIds) {
      const current = audit[recordId] ?? { state: 'clear', conflictIds: [] };
      current.conflictIds.push(conflict.id);
      if (conflict.severity === 'critical') current.state = 'critical';
      else if (current.state !== 'critical') current.state = 'warning';
      audit[recordId] = current;
    }
  }

  const criticalCount = conflicts.filter((item) => item.severity === 'critical').length;
  const warningCount = conflicts.length - criticalCount;
  return {
    sampleId: sample.id,
    conflicts: conflicts.sort((a, b) =>
      a.severity === b.severity ? a.id.localeCompare(b.id) : a.severity === 'critical' ? -1 : 1,
    ),
    audit,
    health: Math.max(0, 100 - criticalCount * 30 - warningCount * 12),
    status: criticalCount > 0 ? 'critical' : warningCount > 0 ? 'warning' : 'healthy',
  };
}

export function validateWorkspace(workspace: Workspace): ValidationResult {
  const sampleValidations: Record<string, SampleValidation> = {};
  const conflicts: ChainConflict[] = [];
  let affectedSamples = 0;

  for (const sample of workspace.samples) {
    const validation = validateSample(sample, workspace.records);
    sampleValidations[sample.id] = validation;
    conflicts.push(...validation.conflicts);
    if (validation.conflicts.length > 0) affectedSamples += 1;
  }

  conflicts.sort((a, b) =>
    a.severity === b.severity
      ? a.sampleCode.localeCompare(b.sampleCode) || a.title.localeCompare(b.title)
      : a.severity === 'critical'
        ? -1
        : 1,
  );

  const criticalCount = conflicts.filter((item) => item.severity === 'critical').length;
  const warningCount = conflicts.length - criticalCount;
  const sampleCount = workspace.samples.length;
  return {
    sampleValidations,
    conflicts,
    stats: {
      sampleCount,
      recordCount: workspace.records.length,
      conflictCount: conflicts.length,
      criticalCount,
      warningCount,
      affectedSamples,
      pendingCount: workspace.records.filter((record) => record.status === 'pending').length,
      complianceRate:
        sampleCount === 0
          ? 100
          : Math.round(((sampleCount - affectedSamples) / sampleCount) * 100),
    },
  };
}

function createPackageId(date: Date, tag: string): string {
  const ymd = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PKG-${ymd}-${tag}-${suffix}`;
}

export function createHandoverPackage(
  samples: Sample[],
  records: TransferRecord[],
  options: { name?: string; createdBy?: string; notes?: string; now?: Date; tag?: string } = {},
): HandoverPackage {
  const now = options.now ?? new Date();
  const scopedSampleIds = new Set(samples.map((sample) => sample.id));
  const scopedRecords = sortChain(
    records.filter((record) => scopedSampleIds.has(record.sampleId)),
  );
  const scopedWorkspace: Workspace = {
    version: 1,
    name: '交接包校验快照',
    updatedAt: now.toISOString(),
    samples,
    records: scopedRecords,
  };
  const validation = validateWorkspace(scopedWorkspace);
  const times = scopedRecords.map((record) => stamp(record.occurredAt)).filter(Number.isFinite);
  const start = times.length ? iso(Math.min(...times)) : samples[0]?.collectedAt ?? now.toISOString();
  const end = times.length ? iso(Math.max(...times)) : now.toISOString();

  return {
    schema: 'sample-chain-package/v1',
    id: createPackageId(now, options.tag ?? 'CHAIN'),
    name: options.name ?? `${samples.map((sample) => sample.code).join(' + ')} 交接包`,
    createdAt: now.toISOString(),
    createdBy: options.createdBy ?? '本地操作员',
    notes: options.notes ?? '由离线样本链工作区生成',
    coverage: { start, end },
    sampleIds: samples.map((sample) => sample.id),
    samples: structuredClone(samples),
    records: structuredClone(scopedRecords),
    integrity: {
      conflictCount: validation.stats.conflictCount,
      criticalCount: validation.stats.criticalCount,
      warningCount: validation.stats.warningCount,
      recordCount: scopedRecords.length,
      sampleCount: samples.length,
      complianceRate: validation.stats.complianceRate,
    },
  };
}

export function mergePackages(
  first: HandoverPackage,
  second: HandoverPackage,
  now = new Date(),
): MergeResult {
  const samples = new Map<string, Sample>();
  for (const sample of [...first.samples, ...second.samples]) {
    samples.set(sample.id, structuredClone(sample));
  }

  const records = new Map<string, TransferRecord>();
  const logicalRecords = new Set<string>();
  for (const record of [...first.records, ...second.records]) {
    const logicalKey = [
      record.sampleId,
      record.occurredAt,
      record.custodian,
      record.location,
    ].join('|');
    if (logicalRecords.has(logicalKey)) continue;
    logicalRecords.add(logicalKey);
    records.set(record.id, structuredClone(record));
  }

  const sampleList = [...samples.values()];
  const recordList = [...records.values()];
  for (const sample of sampleList) {
    const sampleRecords = sortChain(
      recordList.filter((record) => record.sampleId === sample.id),
    );
    sampleRecords.forEach((record, index) => {
      record.sequence = index + 1;
    });
  }

  const workspace: Workspace = {
    version: 1,
    name: `合并工作区 · ${first.name} + ${second.name}`,
    updatedAt: now.toISOString(),
    samples: sampleList,
    records: recordList,
  };
  const validation = validateWorkspace(workspace);
  const times = [
    stamp(first.coverage.start),
    stamp(first.coverage.end),
    stamp(second.coverage.start),
    stamp(second.coverage.end),
  ].filter(Number.isFinite);
  const mergedPackage: HandoverPackage = {
    schema: 'sample-chain-package/v1',
    id: createPackageId(now, 'MERGE'),
    name: `合并包 · ${first.id.slice(-4)} + ${second.id.slice(-4)}`,
    createdAt: now.toISOString(),
    createdBy: '本地操作员',
    notes: `由 ${first.id} 与 ${second.id} 合并生成`,
    coverage: {
      start: times.length ? iso(Math.min(...times)) : now.toISOString(),
      end: times.length ? iso(Math.max(...times)) : now.toISOString(),
    },
    sampleIds: sampleList.map((sample) => sample.id),
    samples: structuredClone(sampleList),
    records: structuredClone(recordList),
    integrity: {
      conflictCount: validation.stats.conflictCount,
      criticalCount: validation.stats.criticalCount,
      warningCount: validation.stats.warningCount,
      recordCount: recordList.length,
      sampleCount: sampleList.length,
      complianceRate: validation.stats.complianceRate,
    },
    parentPackageIds: [first.id, second.id],
  };

  return {
    package: mergedPackage,
    workspace,
    validation,
    addedRecordCount: recordList.length - first.records.length,
    addedSampleCount: sampleList.length - first.samples.length,
  };
}

export function packageConflicts(packageItem: HandoverPackage): ChainConflict[] {
  return validateWorkspace({
    version: 1,
    name: packageItem.name,
    updatedAt: packageItem.createdAt,
    samples: packageItem.samples,
    records: packageItem.records,
  }).conflicts;
}
