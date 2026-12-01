import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FileRecord, WorkspaceState } from '../core/types';
import {
  addDeviceTab,
  addEvidence,
  registerFile,
  removeDeviceTab,
  removeEvidence,
  renameDeviceTab,
  updateEvidence,
  type EvidenceInput,
} from '../core/workspace';
import {
  getAllBlobs,
  loadWorkspace,
  putBlob,
  saveWorkspace,
} from '../core/storage';

export interface UseWorkspace {
  state: WorkspaceState | null;
  blobs: Map<string, Uint8Array>;
  addTab: (name?: string) => void;
  renameTab: (tabId: string, name: string) => void;
  removeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  importFile: (file: File) => Promise<{ record: FileRecord; duplicated: boolean }>;
  createEvidence: (input: EvidenceInput) => void;
  editEvidence: (evidenceId: string, patch: Partial<EvidenceInput>) => void;
  deleteEvidence: (evidenceId: string) => void;
  replaceState: (next: WorkspaceState, blobs: Map<string, Uint8Array>) => Promise<void>;
}

export function useWorkspace(): UseWorkspace {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [blobs, setBlobs] = useState<Map<string, Uint8Array>>(new Map());
  const saveTimer = useRef<number | null>(null);
  const stateRef = useRef<WorkspaceState | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    void (async () => {
      const [loaded, loadedBlobs] = await Promise.all([loadWorkspace(), getAllBlobs()]);
      setState(loaded);
      setBlobs(loadedBlobs);
    })();
  }, []);

  const persist = useCallback((next: WorkspaceState) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void saveWorkspace(next);
    }, 150);
  }, []);

  const mutate = useCallback(
    (updater: (current: WorkspaceState) => WorkspaceState) => {
      setState((current) => {
        if (!current) return current;
        const next = updater(current);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const importFile = useCallback(
    async (file: File) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const current = stateRef.current;
      if (!current) throw new Error('工作区尚未就绪');
      const registered = await registerFile(current, bytes, file.name, file.type);
      persist(registered.state);
      setState(registered.state);
      if (!registered.duplicated) {
        await putBlob(registered.record.id, bytes);
        setBlobs((previous) => new Map(previous).set(registered.record.id, bytes));
      }
      return { record: registered.record, duplicated: registered.duplicated };
    },
    [persist],
  );

  const replaceState = useCallback(async (next: WorkspaceState, nextBlobs: Map<string, Uint8Array>) => {
    for (const [id, bytes] of nextBlobs) {
      if (!blobs.has(id)) await putBlob(id, bytes);
    }
    await saveWorkspace(next);
    setState(next);
    setBlobs(new Map([...blobs, ...nextBlobs]));
  }, [blobs]);

  return useMemo(
    () => ({
      state,
      blobs,
      addTab: (name?: string) => mutate((current) => addDeviceTab(current, name)),
      renameTab: (tabId: string, name: string) =>
        mutate((current) => renameDeviceTab(current, tabId, name)),
      removeTab: (tabId: string) => mutate((current) => removeDeviceTab(current, tabId)),
      setActiveTab: (tabId: string) =>
        mutate((current) => ({ ...current, activeTabId: tabId })),
      importFile,
      createEvidence: (input: EvidenceInput) => mutate((current) => addEvidence(current, input)),
      editEvidence: (evidenceId: string, patch: Partial<EvidenceInput>) =>
        mutate((current) => updateEvidence(current, evidenceId, patch)),
      deleteEvidence: (evidenceId: string) =>
        mutate((current) => removeEvidence(current, evidenceId)),
      replaceState,
    }),
    [state, blobs, mutate, importFile, replaceState],
  );
}
