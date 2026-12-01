import type {
  Conflict,
  Database,
  Investigation,
  RegionSummary,
} from './types.ts';

/**
 * 纯函数领域引擎：冲突检测与按区域汇总。
 * 不读取存储、不触碰 DOM，可在 Node 与浏览器中复用。
 */

export function findLine(db: Database, lineId: string) {
  return db.lines.find((line) => line.id === lineId) ?? null;
}

export function findRegion(db: Database, regionId: string | null) {
  if (regionId === null) return null;
  return db.regions.find((region) => region.id === regionId) ?? null;
}

/**
 * 诊断单条调查记录与当前主数据之间的冲突。
 * 一条记录可能同时存在多个冲突（如区域归属变更后线路又被删除）。
 */
export function diagnoseInvestigation(
  db: Database,
  investigation: Investigation,
): Conflict[] {
  const conflicts: Conflict[] = [];
  const line = findLine(db, investigation.lineId);

  // 当前生效区域优先取线路归属；线路不存在时退回到调查快照区域。
  const currentRegionId = line ? line.regionId : investigation.regionSnapshot.id;
  const currentRegion = findRegion(db, currentRegionId);
  const regionName = currentRegion?.name ?? '未归属 / 区域已删除';
  const base = {
    investigationId: investigation.id,
    investigationCode: investigation.code,
    regionId: currentRegion ? currentRegion.id : null,
    regionName,
  };

  if (!line || line.deleted) {
    conflicts.push({
      ...base,
      kind: 'line-deleted',
      detail: line
        ? `线路「${line.name}」已被删除，调查记录仍保留（编号 ${investigation.code}）`
        : `关联线路已不存在，调查记录仍保留（编号 ${investigation.code}）`,
    });
  }

  if (line && !line.deleted && line.regionId !== investigation.regionSnapshot.id) {
    const newRegion = findRegion(db, line.regionId);
    conflicts.push({
      ...base,
      kind: 'region-changed',
      detail:
        `调查 ${investigation.code} 录入时归属「${investigation.regionSnapshot.name}」，` +
        `当前线路已划归「${newRegion?.name ?? '未知区域'}」`,
    });
  }

  if (!findRegion(db, investigation.regionSnapshot.id)) {
    conflicts.push({
      ...base,
      kind: 'region-deleted',
      detail: `调查 ${investigation.code} 快照中的区域「${investigation.regionSnapshot.name}」已被删除`,
    });
  }

  return conflicts;
}

/** 汇总全部冲突，并按当前区域归属分组。 */
export function collectConflicts(db: Database): Conflict[] {
  return db.investigations.flatMap((investigation) =>
    diagnoseInvestigation(db, investigation),
  );
}

/**
 * 按区域汇总线路、设施、调查与冲突。
 * 已删除线路及其设施、无主调查不会被丢弃，统一计入“未归属”分组，
 * 保证删除主数据后历史调查仍然可见。
 */
export function summarizeByRegion(db: Database): RegionSummary[] {
  const buckets = new Map<string, RegionSummary>();

  const ensure = (regionId: string | null, regionName: string): RegionSummary => {
    const key = regionId ?? '__orphan__';
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        regionId: regionId ?? '',
        regionName: regionId ? regionName : '未归属 / 区域已删除',
        lineCount: 0,
        deletedLineCount: 0,
        facilityCount: 0,
        affectedFacilityUnits: 0,
        investigationCount: 0,
        affectedHouseholds: 0,
        conflictCount: 0,
        conflicts: [],
      };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  for (const line of db.lines) {
    const region = findRegion(db, line.regionId);
    const bucket = ensure(region ? region.id : null, region?.name ?? '');
    if (line.deleted) {
      bucket.deletedLineCount += 1;
    } else {
      bucket.lineCount += 1;
    }
  }

  for (const facility of db.facilities) {
    const line = findLine(db, facility.lineId);
    const regionId = line && !line.deleted ? line.regionId : null;
    const region = findRegion(db, regionId);
    const bucket = ensure(regionId, region?.name ?? '');
    bucket.facilityCount += 1;
    bucket.affectedFacilityUnits += facility.affectedCount;
  }

  for (const investigation of db.investigations) {
    const line = findLine(db, investigation.lineId);
    const regionId = line && !line.deleted ? line.regionId : null;
    const region = findRegion(db, regionId);
    const bucket = ensure(regionId, region?.name ?? '');
    bucket.investigationCount += 1;
    bucket.affectedHouseholds += investigation.households;
  }

  for (const conflict of collectConflicts(db)) {
    const bucket = ensure(conflict.regionId, conflict.regionName);
    bucket.conflictCount += 1;
    bucket.conflicts.push(conflict);
  }

  return [...buckets.values()].sort((a, b) => {
    if (a.regionId === '') return 1;
    if (b.regionId === '') return -1;
    return a.regionName.localeCompare(b.regionName, 'zh-Hans-CN');
  });
}

/** 全局冲突计数，供顶部摘要徽标使用。 */
export function totalConflictCount(db: Database): number {
  return collectConflicts(db).length;
}
