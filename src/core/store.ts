import type {
  Database,
  Facility,
  Investigation,
  Line,
  Region,
} from './types.ts';

/**
 * 本地持久化仓库。仅使用 localStorage，不发起任何网络请求。
 */

const STORAGE_KEY = 'rural-outage-workspace:db:v1';

export function createEmptyDatabase(): Database {
  return {
    version: 1,
    regions: [],
    lines: [],
    facilities: [],
    investigations: [],
  };
}

export function loadDatabase(): Database {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return createEmptyDatabase();
  try {
    const parsed = JSON.parse(raw) as Partial<Database>;
    return {
      version: 1,
      regions: parsed.regions ?? [],
      lines: parsed.lines ?? [],
      facilities: parsed.facilities ?? [],
      investigations: parsed.investigations ?? [],
    };
  } catch (error) {
    // 数据损坏时不覆盖，交由界面提示导出抢救。
    console.error('本地数据解析失败，已回退到空数据集：', error);
    return createEmptyDatabase();
  }
}

export function saveDatabase(db: Database): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function clearDatabase(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

type Listener = () => void;

export interface InvestigationDraft {
  code: string;
  lineId: string;
  outageStart: string;
  outageEnd: string;
  cause: string;
  households: number;
  action: string;
  recorder: string;
}

/**
 * 集中式状态容器。所有写操作都在此完成并广播变更，
 * 组件订阅后重新渲染，保证区域归属修改时冲突摘要即时更新。
 */
export class Store {
  private db: Database;
  private listeners = new Set<Listener>();

  constructor(initial?: Database) {
    this.db = initial ?? loadDatabase();
  }

  get state(): Database {
    return this.db;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private commit(): void {
    saveDatabase(this.db);
    this.listeners.forEach((listener) => listener());
  }

  /** 测试与导入场景使用：整体替换数据集。 */
  replaceDatabase(next: Database): void {
    this.db = { ...createEmptyDatabase(), ...next, version: 1 };
    this.commit();
  }

  // ---- 区域 -------------------------------------------------------------

  addRegion(input: Pick<Region, 'name' | 'note'>): Region {
    const region: Region = {
      id: makeId('reg'),
      name: input.name.trim(),
      note: input.note.trim(),
      createdAt: Date.now(),
    };
    this.db.regions.push(region);
    this.commit();
    return region;
  }

  updateRegion(id: string, patch: Partial<Pick<Region, 'name' | 'note'>>): void {
    const region = this.db.regions.find((item) => item.id === id);
    if (!region) return;
    Object.assign(region, patch);
    this.commit();
  }

  /**
   * 删除区域：区域下的线路转为无主（regionId 指向空），
   * 调查记录保留并由引擎报告 region-deleted 冲突，绝不静默删除。
   */
  deleteRegion(id: string): { movedLines: number; keptInvestigations: number } {
    const movedLines = this.db.lines.filter((line) => line.regionId === id).length;
    const keptInvestigations = this.db.investigations.filter(
      (item) => item.regionSnapshot.id === id,
    ).length;
    this.db.regions = this.db.regions.filter((region) => region.id !== id);
    this.db.lines.forEach((line) => {
      if (line.regionId === id) line.regionId = '';
    });
    this.commit();
    return { movedLines, keptInvestigations };
  }

  // ---- 线路 -------------------------------------------------------------

  addLine(input: Pick<Line, 'name' | 'regionId' | 'voltage'>): Line {
    const line: Line = {
      id: makeId('line'),
      name: input.name.trim(),
      regionId: input.regionId,
      voltage: input.voltage.trim(),
      deleted: false,
      createdAt: Date.now(),
    };
    this.db.lines.push(line);
    this.commit();
    return line;
  }

  updateLine(id: string, patch: Partial<Pick<Line, 'name' | 'regionId' | 'voltage'>>): void {
    const line = this.db.lines.find((item) => item.id === id);
    if (!line) return;
    Object.assign(line, patch);
    this.commit();
  }

  /**
   * 删除线路采用软删除：
   * - 已有调查记录时仅置 deleted=true，记录、设施全部保留并产生冲突；
   * - 完全没有调查记录时允许物理删除，设施因失去归属一并转入待清理列表。
   * 返回值用于界面明示“保留了哪些数据”，杜绝静默删除。
   */
  deleteLine(id: string): {
    softDeleted: boolean;
    keptInvestigations: number;
    keptFacilities: number;
  } {
    const line = this.db.lines.find((item) => item.id === id);
    if (!line) return { softDeleted: false, keptInvestigations: 0, keptFacilities: 0 };
    const keptInvestigations = this.db.investigations.filter(
      (item) => item.lineId === id,
    ).length;
    const keptFacilities = this.db.facilities.filter(
      (item) => item.lineId === id,
    ).length;

    if (keptInvestigations > 0) {
      line.deleted = true;
      this.commit();
      return { softDeleted: true, keptInvestigations, keptFacilities };
    }

    this.db.lines = this.db.lines.filter((item) => item.id !== id);
    this.commit();
    return { softDeleted: false, keptInvestigations: 0, keptFacilities };
  }

  // ---- 设施 -------------------------------------------------------------

  addFacility(
    input: Pick<Facility, 'name' | 'lineId' | 'facilityType' | 'affectedCount' | 'note'>,
  ): Facility {
    const facility: Facility = {
      id: makeId('fac'),
      name: input.name.trim(),
      lineId: input.lineId,
      facilityType: input.facilityType.trim(),
      affectedCount: Math.max(0, Math.floor(input.affectedCount) || 0),
      note: input.note.trim(),
      createdAt: Date.now(),
    };
    this.db.facilities.push(facility);
    this.commit();
    return facility;
  }

  updateFacility(
    id: string,
    patch: Partial<Pick<Facility, 'name' | 'lineId' | 'facilityType' | 'affectedCount' | 'note'>>,
  ): void {
    const facility = this.db.facilities.find((item) => item.id === id);
    if (!facility) return;
    Object.assign(facility, patch);
    this.commit();
  }

  deleteFacility(id: string): void {
    this.db.facilities = this.db.facilities.filter((item) => item.id !== id);
    this.commit();
  }

  // ---- 调查 -------------------------------------------------------------

  addInvestigation(draft: InvestigationDraft): Investigation {
    const line = this.db.lines.find((item) => item.id === draft.lineId);
    const region = this.db.regions.find((item) => item.id === line?.regionId);
    const investigation: Investigation = {
      id: makeId('inv'),
      code: draft.code.trim(),
      lineId: draft.lineId,
      regionSnapshot: region
        ? { id: region.id, name: region.name }
        : { id: '', name: '未归属' },
      outageStart: draft.outageStart,
      outageEnd: draft.outageEnd,
      cause: draft.cause.trim(),
      households: Math.max(0, Math.floor(draft.households) || 0),
      action: draft.action.trim(),
      recorder: draft.recorder.trim(),
      createdAt: Date.now(),
    };
    this.db.investigations.push(investigation);
    this.commit();
    return investigation;
  }

  deleteInvestigation(id: string): void {
    this.db.investigations = this.db.investigations.filter((item) => item.id !== id);
    this.commit();
  }

  /**
   * 从旧调查复制“未变基础信息”。
   * 仅复制静态字段（线路、停电时间、原因、处置、记录人），
   * 编号与户数需录入人重新确认，避免把旧结论当成新调查。
   */
  copyBaseline(sourceId: string): InvestigationDraft | null {
    const source = this.db.investigations.find((item) => item.id === sourceId);
    if (!source) return null;
    return {
      code: '',
      lineId: source.lineId,
      outageStart: source.outageStart,
      outageEnd: source.outageEnd,
      cause: source.cause,
      households: 0,
      action: source.action,
      recorder: source.recorder,
    };
  }
}
