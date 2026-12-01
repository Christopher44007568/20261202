import { writable, derived, get } from 'svelte/store';
import type {
  ChecklistItem,
  EvidenceRecord,
  OperationAction,
  OperationEntry,
  PersistedState,
  Version,
} from './types';

const STORAGE_KEY = 'evidence-review-console/v1';

function uid(): string {
  return (
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  );
}

function nowLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (Array.isArray(parsed.records) && Array.isArray(parsed.operations)) {
        return parsed;
      }
    }
  } catch {
    // corrupted storage -> start fresh
  }
  return { records: [], operations: [] };
}

function createStore() {
  const { subscribe, update } = writable<PersistedState>(loadState());

  subscribe((state) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // storage full or unavailable
    }
  });

  function log(
    state: PersistedState,
    record: EvidenceRecord,
    versionNo: number | null,
    action: OperationAction,
    detail: string,
  ): OperationEntry[] {
    const entry: OperationEntry = {
      id: uid(),
      at: nowLocal(),
      recordId: record.id,
      evidenceNo: record.evidenceNo,
      versionNo,
      action,
      detail,
    };
    return [...state.operations, entry];
  }

  return {
    subscribe,

    createRecord(evidenceNo: string): string {
      const id = uid();
      update((state) => {
        const version: Version = {
          versionNo: 1,
          observation: '',
          checklist: [],
          status: 'draft',
          createdAt: nowLocal(),
          confirmedAt: null,
          reopenedAt: null,
        };
        const record: EvidenceRecord = {
          id,
          evidenceNo: evidenceNo.trim(),
          createdAt: nowLocal(),
          versions: [version],
          activeVersion: 1,
        };
        return {
          records: [...state.records, record],
          operations: log(state, record, 1, 'create', '新建复核记录，创建第 1 版草稿'),
        };
      });
      return id;
    },

    saveDraft(
      recordId: string,
      observation: string,
      checklist: ChecklistItem[],
    ): boolean {
      let ok = false;
      update((state) => {
        const record = state.records.find((r) => r.id === recordId);
        if (!record) return state;
        const version = record.versions.find(
          (v) => v.versionNo === record.activeVersion,
        );
        if (!version || version.status !== 'draft') return state;
        ok = true;
        version.observation = observation;
        version.checklist = checklist.map((c) => ({ ...c }));
        return {
          records: [...state.records],
          operations: log(
            state,
            record,
            version.versionNo,
            'edit',
            `保存第 ${version.versionNo} 版草稿（核对项 ${checklist.length} 条）`,
          ),
        };
      });
      return ok;
    },

    confirm(recordId: string): boolean {
      let ok = false;
      update((state) => {
        const record = state.records.find((r) => r.id === recordId);
        if (!record) return state;
        const version = record.versions.find(
          (v) => v.versionNo === record.activeVersion,
        );
        if (!version || version.status !== 'draft') return state;
        ok = true;
        version.status = 'confirmed';
        version.confirmedAt = nowLocal();
        return {
          records: [...state.records],
          operations: log(
            state,
            record,
            version.versionNo,
            'confirm',
            `确认第 ${version.versionNo} 版，记录已在本地锁定`,
          ),
        };
      });
      return ok;
    },

    reopen(recordId: string, newVersionNo: number): boolean {
      let ok = false;
      update((state) => {
        const record = state.records.find((r) => r.id === recordId);
        if (!record) return state;
        const current = record.versions.find(
          (v) => v.versionNo === record.activeVersion,
        );
        if (!current || current.status !== 'confirmed') return state;
        if (
          !Number.isInteger(newVersionNo) ||
          newVersionNo < 1 ||
          record.versions.some((v) => v.versionNo === newVersionNo)
        ) {
          return state;
        }
        ok = true;
        const at = nowLocal();
        current.status = 'superseded';
        current.reopenedAt = at;
        const next: Version = {
          versionNo: newVersionNo,
          observation: current.observation,
          checklist: current.checklist.map((c) => ({ ...c, id: uid() })),
          status: 'draft',
          createdAt: at,
          confirmedAt: null,
          reopenedAt: null,
        };
        record.versions = [...record.versions, next].sort(
          (a, b) => a.versionNo - b.versionNo,
        );
        record.activeVersion = newVersionNo;
        return {
          records: [...state.records],
          operations: log(
            state,
            record,
            current.versionNo,
            'reopen',
            `撤销第 ${current.versionNo} 版锁定（原确认时间 ${current.confirmedAt} 保留），重开为第 ${newVersionNo} 版草稿`,
          ),
        };
      });
      return ok;
    },

    deleteRecord(recordId: string): void {
      update((state) => {
        const record = state.records.find((r) => r.id === recordId);
        if (!record) return state;
        return {
          records: state.records.filter((r) => r.id !== recordId),
          operations: log(
            state,
            record,
            null,
            'delete',
            `删除记录（共 ${record.versions.length} 个版本），操作日志保留`,
          ),
        };
      });
    },
  };
}

export const store = createStore();

export const selectedId = writable<string | null>(null);

export const selectedRecord = derived(
  [store, selectedId],
  ([$store, $selectedId]) =>
    $store.records.find((r) => r.id === $selectedId) ?? null,
);

export function getState(): PersistedState {
  return get(store);
}
