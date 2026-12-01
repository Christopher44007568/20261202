import { ZONES } from './catalog-zones';
import { CHECKLIST_ITEMS, ITEM_BY_ID, ZONE_BY_ID, itemKey } from './catalog';
import {
  buildAggregate,
  checkAggregationIntegrity,
  createEmptyResponse,
  applyVerdictChange,
  validateAllZones,
  type ResponseMap,
} from './checklist-core';
import { downloadJson, fileToPhotoRef, makeLibraryPhoto } from './photos';
import type {
  Issue,
  ItemResponse,
  PhotoRef,
  RectStatus,
  SubmissionRecord,
  Verdict,
} from './types';

const STORAGE_PREFIX = 'venue-checklist:v1:';
const SUBMISSIONS_KEY = 'venue-checklist:submissions:v1';

export type ViewMode = 'inspect' | 'summary';
export type ToastTone = 'info' | 'success' | 'warn';

export interface ToastState {
  id: number;
  text: string;
  tone: ToastTone;
}

/**
 * 全局检查表状态。两个区域标签页共享同一个 store，
 * 但响应按 `zoneId::itemId` 分键、按区域分片持久化，切换标签不丢草稿。
 */
class ChecklistStore {
  activeZoneId = $state<string>(ZONES[0].id);
  view = $state<ViewMode>('inspect');
  responses = $state<ResponseMap>({});
  zoneInspectors = $state<Record<string, string>>({});
  /** 每个区域最近聚焦的字段 data-focus-key，切回区域时恢复焦点 */
  lastFocusKey = $state<Record<string, string>>({});
  savedAt = $state<Record<string, number>>({});
  issues = $state<Issue[]>([]);
  showIssues = $state(false);
  submission = $state<SubmissionRecord | null>(null);
  toast = $state<ToastState | null>(null);
  /** 需要滚动定位并聚焦的检查项 */
  highlightItem = $state<string | null>(null);
  focusRequest = $state<{ key: string; nonce: number } | null>(null);
  photoPreview = $state<PhotoRef | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.hydrate();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => this.handleStorageEvent(event));
    }
  }

  // ---------- 持久化与多浏览器标签同步 ----------

  private hydrate(): void {
    for (const zone of ZONES) {
      try {
        const raw = window.localStorage.getItem(STORAGE_PREFIX + zone.id);
        if (raw) {
          const slice = JSON.parse(raw) as ResponseMap;
          for (const [key, value] of Object.entries(slice)) {
            this.responses[key] = { ...createEmptyResponse(), ...value };
          }
        }
        const inspector = window.localStorage.getItem(STORAGE_PREFIX + zone.id + ':inspector');
        if (inspector) this.zoneInspectors[zone.id] = inspector;
      } catch {
        // 损坏的本地缓存忽略，按空草稿启动
      }
    }
    try {
      const raw = window.localStorage.getItem(SUBMISSIONS_KEY);
      if (raw) this.submission = JSON.parse(raw) as SubmissionRecord;
    } catch {
      this.submission = null;
    }
  }

  private persistZone(zoneId: string): void {
    const prefix = `${zoneId}::`;
    const slice: ResponseMap = {};
    for (const [key, value] of Object.entries(this.responses)) {
      if (key.startsWith(prefix)) slice[key] = value;
    }
    try {
      window.localStorage.setItem(STORAGE_PREFIX + zoneId, JSON.stringify(slice));
      window.localStorage.setItem(
        STORAGE_PREFIX + zoneId + ':inspector',
        this.zoneInspectors[zoneId] ?? '',
      );
      this.savedAt[zoneId] = Date.now();
    } catch {
      this.showToast('本地存储空间不足，草稿仅保留在当前页面', 'warn');
    }
  }

  /** 其它浏览器标签页写入同一区域时，同步分片状态 */
  private handleStorageEvent(event: StorageEvent): void {
    if (!event.key || !event.key.startsWith(STORAGE_PREFIX)) return;
    const suffix = event.key.slice(STORAGE_PREFIX.length);
    if (suffix.endsWith(':inspector')) {
      const zoneId = suffix.slice(0, -':inspector'.length);
      this.zoneInspectors[zoneId] = event.newValue ?? '';
      return;
    }
    const zoneId = suffix;
    if (!ZONES.some((zone) => zone.id === zoneId)) return;
    const prefix = `${zoneId}::`;
    for (const key of Object.keys(this.responses)) {
      if (key.startsWith(prefix)) delete this.responses[key];
    }
    if (event.newValue) {
      try {
        const slice = JSON.parse(event.newValue) as ResponseMap;
        for (const [key, value] of Object.entries(slice)) this.responses[key] = value;
      } catch {
        // 忽略无法解析的分片
      }
    }
  }

  // ---------- 导航与焦点 ----------

  switchZone(zoneId: string): void {
    this.activeZoneId = zoneId;
    this.view = 'inspect';
  }

  openSummary(): void {
    this.view = 'summary';
  }

  backToInspect(): void {
    this.view = 'inspect';
  }

  rememberFocus(zoneId: string, focusKey: string): void {
    this.lastFocusKey[zoneId] = focusKey;
  }

  requestFocus(key: string): void {
    this.focusRequest = { key, nonce: Date.now() + Math.random() };
  }

  // ---------- 草稿字段更新 ----------

  responseFor(zoneId: string, itemId: string): ItemResponse {
    return this.responses[itemKey(zoneId, itemId)] ?? createEmptyResponse();
  }

  private updateResponse(
    zoneId: string,
    itemId: string,
    produce: (response: ItemResponse) => void,
  ): void {
    const key = itemKey(zoneId, itemId);
    const current = this.responses[key] ?? createEmptyResponse();
    const next: ItemResponse = { ...current, answers: { ...current.answers }, photos: [...current.photos] };
    produce(next);
    next.updatedAt = Date.now();
    this.responses = { ...this.responses, [key]: next };
    this.persistZone(zoneId);
    this.refreshIssuesIfOpen();
  }

  /** 异常条件（正常/异常）变化：只联动重开下游依赖项 */
  setVerdict(zoneId: string, itemId: string, verdict: Verdict): void {
    const result = applyVerdictChange(this.responses, zoneId, itemId, verdict);
    this.responses = result.responses;
    this.persistZone(zoneId);
    this.refreshIssuesIfOpen();
    if (result.reopenedIds.length > 0) {
      const codes = result.reopenedIds
        .map((id) => ITEM_BY_ID.get(id)?.code ?? id)
        .join('、');
      this.showToast(`异常条件已变化，仅联动重开 ${result.reopenedIds.length} 个依赖补充项（${codes}）`, 'warn');
    }
  }

  setAnomalyType(zoneId: string, itemId: string, value: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.anomalyType = value;
    });
  }

  setAnomalyNote(zoneId: string, itemId: string, value: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.anomalyNote = value;
    });
  }

  setAnswer(zoneId: string, itemId: string, questionId: string, value: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.answers[questionId] = value;
    });
  }

  setReviewer(zoneId: string, itemId: string, value: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.reviewer = value;
    });
  }

  setRectStatus(zoneId: string, itemId: string, status: RectStatus): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.rectStatus = status;
    });
  }

  setRectNote(zoneId: string, itemId: string, value: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.rectNote = value;
    });
  }

  setInspector(zoneId: string, value: string): void {
    this.zoneInspectors[zoneId] = value;
    this.persistZone(zoneId);
  }

  // ---------- 照片引用 ----------

  async addUploadedPhotos(zoneId: string, itemId: string, files: File[]): Promise<void> {
    const item = ITEM_BY_ID.get(itemId);
    if (!item || files.length === 0) return;
    for (const file of files) {
      try {
        const current = this.responseFor(zoneId, itemId);
        const photo = await fileToPhotoRef(file, item.code, current.photos);
        this.updateResponse(zoneId, itemId, (r) => {
          r.photos.push(photo);
        });
      } catch (error) {
        this.showToast(error instanceof Error ? error.message : '照片添加失败', 'warn');
      }
    }
  }

  addLibraryPhoto(zoneId: string, itemId: string, libraryRef: string): void {
    const item = ITEM_BY_ID.get(itemId);
    if (!item) return;
    const photo = makeLibraryPhoto(item.code, libraryRef);
    this.updateResponse(zoneId, itemId, (r) => {
      r.photos.push(photo);
    });
    this.showToast(`已添加照片引用 ${photo.ref}`, 'success');
  }

  removePhoto(zoneId: string, itemId: string, photoId: string): void {
    this.updateResponse(zoneId, itemId, (r) => {
      r.photos = r.photos.filter((photo) => photo.id !== photoId);
    });
  }

  openPhotoPreview(photo: PhotoRef): void {
    this.photoPreview = photo;
  }

  closePhotoPreview(): void {
    this.photoPreview = null;
  }

  // ---------- 区域重置 ----------

  resetZone(zoneId: string): void {
    const prefix = `${zoneId}::`;
    const next: ResponseMap = {};
    for (const [key, value] of Object.entries(this.responses)) {
      if (!key.startsWith(prefix)) next[key] = value;
    }
    this.responses = next;
    this.zoneInspectors[zoneId] = '';
    this.issues = this.issues.filter((issue) => issue.zoneId !== zoneId);
    this.persistZone(zoneId);
    this.showToast(`已清空「${ZONE_BY_ID.get(zoneId)?.name ?? zoneId}」的全部草稿`, 'info');
  }

  // ---------- 提交与汇总 ----------

  private refreshIssuesIfOpen(): void {
    if (this.showIssues) this.issues = validateAllZones(this.responses);
  }

  /** 最终提交：缺少必需照片 / 复查人 / 未判定项时阻止 */
  requestSubmit(): boolean {
    const issues = validateAllZones(this.responses);
    this.issues = issues;
    if (issues.length > 0) {
      this.showIssues = true;
      this.view = 'inspect';
      this.showToast(`提交被阻止：还有 ${issues.length} 项必须处理的问题`, 'warn');
      return false;
    }

    const rows = buildAggregate(this.responses);
    const integrity = checkAggregationIntegrity(rows);
    const record: SubmissionRecord = {
      id: `SUB-${Date.now().toString(36).toUpperCase()}`,
      submittedAt: Date.now(),
      zones: ZONES.map((zone) => zone.id),
      totalItems: rows.length,
      abnormalItems: rows.filter((row) => row.response.verdict === 'abnormal').length,
      photoCount: rows.reduce((sum, row) => sum + row.response.photos.length, 0),
      reviewerCount: new Set(
        rows
          .filter((row) => row.response.reviewer.trim())
          .map((row) => `${row.zone.id}|${row.response.reviewer.trim()}`),
      ).size,
      payload: {
        integrity,
        rows: rows.map((row) => ({
          key: row.key,
          code: row.item.code,
          zone: row.zone.name,
          facility: row.facility.name,
          item: row.item.title,
          active: row.active,
          verdict: row.response.verdict,
          anomalyType: row.response.anomalyType,
          photos: row.response.photos.map((photo) => ({ ref: photo.ref, name: photo.name })),
          reviewer: row.response.reviewer,
          rectStatus: row.response.rectStatus,
          answers: row.response.answers,
        })),
      },
    };
    this.submission = record;
    try {
      window.localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(record));
    } catch {
      // 提交记录持久化失败不影响本次结果
    }
    this.showIssues = false;
    this.showToast('检查记录已提交并本地封存（未连接后端）', 'success');
    return true;
  }

  locateIssue(issue: Issue): void {
    this.activeZoneId = issue.zoneId;
    this.view = 'inspect';
    this.highlightItem = issue.itemId;
    this.showIssues = false;
    const field = issue.field ?? 'verdict';
    this.requestFocus(`${issue.zoneId}|${issue.itemId}|${field}`);
  }

  dismissIssues(): void {
    this.showIssues = false;
  }

  closeSubmission(): void {
    this.submission = null;
    try {
      window.localStorage.removeItem(SUBMISSIONS_KEY);
    } catch {
      // ignore
    }
  }

  exportSummary(): void {
    const rows = buildAggregate(this.responses);
    const integrity = checkAggregationIntegrity(rows);
    downloadJson(`活动场地检查表-汇总-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      integrity,
      zones: ZONES.map((zone) => ({
        id: zone.id,
        name: zone.name,
        inspector: this.zoneInspectors[zone.id] ?? '',
      })),
      items: rows.map((row) => ({
        key: row.key,
        code: row.item.code,
        zoneId: row.zone.id,
        zone: row.zone.name,
        facilityId: row.facility.id,
        facility: row.facility.name,
        itemId: row.item.id,
        title: row.item.title,
        active: row.active,
        verdict: row.response.verdict,
        anomalyType: row.response.anomalyType,
        anomalyNote: row.response.anomalyNote,
        requiredPhotos: row.item.requiredPhotos,
        photos: row.response.photos.map((photo) => ({
          ref: photo.ref,
          name: photo.name,
          source: photo.source,
        })),
        reviewer: row.response.reviewer,
        rectStatus: row.response.rectStatus,
        rectNote: row.response.rectNote,
        answers: row.response.answers,
        issues: row.issues.map((issue) => issue.message),
      })),
    });
    this.showToast('汇总 JSON 已导出', 'success');
  }

  // ---------- 轻提示 ----------

  showToast(text: string, tone: ToastTone = 'info'): void {
    this.toast = { id: Date.now() + Math.random(), text, tone };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3600);
  }

  dismissToast(): void {
    this.toast = null;
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }

  /** 目录项总数（供界面口径展示） */
  get catalogCount(): number {
    return CHECKLIST_ITEMS.length;
  }
}

export const store = new ChecklistStore();
