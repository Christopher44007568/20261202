export function findLine(db, lineId) {
    return db.lines.find((line)=>line.id === lineId) ?? null;
}
export function findRegion(db, regionId) {
    if (regionId === null) return null;
    return db.regions.find((region)=>region.id === regionId) ?? null;
}
export function diagnoseInvestigation(db, investigation) {
    const conflicts = [];
    const line = findLine(db, investigation.lineId);
    const currentRegionId = line ? line.regionId : investigation.regionSnapshot.id;
    const currentRegion = findRegion(db, currentRegionId);
    const regionName = currentRegion?.name ?? '未归属 / 区域已删除';
    const base = {
        investigationId: investigation.id,
        investigationCode: investigation.code,
        regionId: currentRegion ? currentRegion.id : null,
        regionName
    };
    if (!line || line.deleted) {
        conflicts.push({
            ...base,
            kind: 'line-deleted',
            detail: line ? `线路「${line.name}」已被删除，调查记录仍保留（编号 ${investigation.code}）` : `关联线路已不存在，调查记录仍保留（编号 ${investigation.code}）`
        });
    }
    if (line && !line.deleted && line.regionId !== investigation.regionSnapshot.id) {
        const newRegion = findRegion(db, line.regionId);
        conflicts.push({
            ...base,
            kind: 'region-changed',
            detail: `调查 ${investigation.code} 录入时归属「${investigation.regionSnapshot.name}」，` + `当前线路已划归「${newRegion?.name ?? '未知区域'}」`
        });
    }
    if (!findRegion(db, investigation.regionSnapshot.id)) {
        conflicts.push({
            ...base,
            kind: 'region-deleted',
            detail: `调查 ${investigation.code} 快照中的区域「${investigation.regionSnapshot.name}」已被删除`
        });
    }
    return conflicts;
}
export function collectConflicts(db) {
    return db.investigations.flatMap((investigation)=>diagnoseInvestigation(db, investigation));
}
export function summarizeByRegion(db) {
    const buckets = new Map();
    const ensure = (regionId, regionName)=>{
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
                conflicts: []
            };
            buckets.set(key, bucket);
        }
        return bucket;
    };
    for (const line of db.lines){
        const region = findRegion(db, line.regionId);
        const bucket = ensure(region ? region.id : null, region?.name ?? '');
        if (line.deleted) {
            bucket.deletedLineCount += 1;
        } else {
            bucket.lineCount += 1;
        }
    }
    for (const facility of db.facilities){
        const line = findLine(db, facility.lineId);
        const regionId = line && !line.deleted ? line.regionId : null;
        const region = findRegion(db, regionId);
        const bucket = ensure(regionId, region?.name ?? '');
        bucket.facilityCount += 1;
        bucket.affectedFacilityUnits += facility.affectedCount;
    }
    for (const investigation of db.investigations){
        const line = findLine(db, investigation.lineId);
        const regionId = line && !line.deleted ? line.regionId : null;
        const region = findRegion(db, regionId);
        const bucket = ensure(regionId, region?.name ?? '');
        bucket.investigationCount += 1;
        bucket.affectedHouseholds += investigation.households;
    }
    for (const conflict of collectConflicts(db)){
        const bucket = ensure(conflict.regionId, conflict.regionName);
        bucket.conflictCount += 1;
        bucket.conflicts.push(conflict);
    }
    return [
        ...buckets.values()
    ].sort((a, b)=>{
        if (a.regionId === '') return 1;
        if (b.regionId === '') return -1;
        return a.regionName.localeCompare(b.regionName, 'zh-Hans-CN');
    });
}
export function totalConflictCount(db) {
    return collectConflicts(db).length;
}
