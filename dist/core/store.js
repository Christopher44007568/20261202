const STORAGE_KEY = 'rural-outage-workspace:db:v1';
export function createEmptyDatabase() {
    return {
        version: 1,
        regions: [],
        lines: [],
        facilities: [],
        investigations: []
    };
}
export function loadDatabase() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyDatabase();
    try {
        const parsed = JSON.parse(raw);
        return {
            version: 1,
            regions: parsed.regions ?? [],
            lines: parsed.lines ?? [],
            facilities: parsed.facilities ?? [],
            investigations: parsed.investigations ?? []
        };
    } catch (error) {
        console.error('本地数据解析失败，已回退到空数据集：', error);
        return createEmptyDatabase();
    }
}
export function saveDatabase(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}
export function clearDatabase() {
    localStorage.removeItem(STORAGE_KEY);
}
export function makeId(prefix) {
    const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}_${random}`;
}
export class Store {
    db;
    listeners = new Set();
    constructor(initial){
        this.db = initial ?? loadDatabase();
    }
    get state() {
        return this.db;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return ()=>this.listeners.delete(listener);
    }
    commit() {
        saveDatabase(this.db);
        this.listeners.forEach((listener)=>listener());
    }
    replaceDatabase(next) {
        this.db = {
            ...createEmptyDatabase(),
            ...next,
            version: 1
        };
        this.commit();
    }
    addRegion(input) {
        const region = {
            id: makeId('reg'),
            name: input.name.trim(),
            note: input.note.trim(),
            createdAt: Date.now()
        };
        this.db.regions.push(region);
        this.commit();
        return region;
    }
    updateRegion(id, patch) {
        const region = this.db.regions.find((item)=>item.id === id);
        if (!region) return;
        Object.assign(region, patch);
        this.commit();
    }
    deleteRegion(id) {
        const movedLines = this.db.lines.filter((line)=>line.regionId === id).length;
        const keptInvestigations = this.db.investigations.filter((item)=>item.regionSnapshot.id === id).length;
        this.db.regions = this.db.regions.filter((region)=>region.id !== id);
        this.db.lines.forEach((line)=>{
            if (line.regionId === id) line.regionId = '';
        });
        this.commit();
        return {
            movedLines,
            keptInvestigations
        };
    }
    addLine(input) {
        const line = {
            id: makeId('line'),
            name: input.name.trim(),
            regionId: input.regionId,
            voltage: input.voltage.trim(),
            deleted: false,
            createdAt: Date.now()
        };
        this.db.lines.push(line);
        this.commit();
        return line;
    }
    updateLine(id, patch) {
        const line = this.db.lines.find((item)=>item.id === id);
        if (!line) return;
        Object.assign(line, patch);
        this.commit();
    }
    deleteLine(id) {
        const line = this.db.lines.find((item)=>item.id === id);
        if (!line) return {
            softDeleted: false,
            keptInvestigations: 0,
            keptFacilities: 0
        };
        const keptInvestigations = this.db.investigations.filter((item)=>item.lineId === id).length;
        const keptFacilities = this.db.facilities.filter((item)=>item.lineId === id).length;
        if (keptInvestigations > 0) {
            line.deleted = true;
            this.commit();
            return {
                softDeleted: true,
                keptInvestigations,
                keptFacilities
            };
        }
        this.db.lines = this.db.lines.filter((item)=>item.id !== id);
        this.commit();
        return {
            softDeleted: false,
            keptInvestigations: 0,
            keptFacilities
        };
    }
    addFacility(input) {
        const facility = {
            id: makeId('fac'),
            name: input.name.trim(),
            lineId: input.lineId,
            facilityType: input.facilityType.trim(),
            affectedCount: Math.max(0, Math.floor(input.affectedCount) || 0),
            note: input.note.trim(),
            createdAt: Date.now()
        };
        this.db.facilities.push(facility);
        this.commit();
        return facility;
    }
    updateFacility(id, patch) {
        const facility = this.db.facilities.find((item)=>item.id === id);
        if (!facility) return;
        Object.assign(facility, patch);
        this.commit();
    }
    deleteFacility(id) {
        this.db.facilities = this.db.facilities.filter((item)=>item.id !== id);
        this.commit();
    }
    addInvestigation(draft) {
        const line = this.db.lines.find((item)=>item.id === draft.lineId);
        const region = this.db.regions.find((item)=>item.id === line?.regionId);
        const investigation = {
            id: makeId('inv'),
            code: draft.code.trim(),
            lineId: draft.lineId,
            regionSnapshot: region ? {
                id: region.id,
                name: region.name
            } : {
                id: '',
                name: '未归属'
            },
            outageStart: draft.outageStart,
            outageEnd: draft.outageEnd,
            cause: draft.cause.trim(),
            households: Math.max(0, Math.floor(draft.households) || 0),
            action: draft.action.trim(),
            recorder: draft.recorder.trim(),
            createdAt: Date.now()
        };
        this.db.investigations.push(investigation);
        this.commit();
        return investigation;
    }
    deleteInvestigation(id) {
        this.db.investigations = this.db.investigations.filter((item)=>item.id !== id);
        this.commit();
    }
    copyBaseline(sourceId) {
        const source = this.db.investigations.find((item)=>item.id === sourceId);
        if (!source) return null;
        return {
            code: '',
            lineId: source.lineId,
            outageStart: source.outageStart,
            outageEnd: source.outageEnd,
            cause: source.cause,
            households: 0,
            action: source.action,
            recorder: source.recorder
        };
    }
}
