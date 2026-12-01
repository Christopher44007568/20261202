import type {
  DeviceTab,
  Evidence,
  FileRecord,
  Manifest,
  PackageSummary,
  WorkspaceState,
} from './types';
import { SCHEMA_VERSION } from './types';
import { sha256Hex, uuid } from './hashing';

export function createWorkspace(): WorkspaceState {
  const now = new Date().toISOString();
  const firstTab: DeviceTab = {
    id: uuid(),
    name: '设备标签页 1',
    createdAt: now,
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    workspaceId: uuid(),
    createdAt: now,
    updatedAt: now,
    deviceTabs: [firstTab],
    files: {},
    evidence: [],
    activeTabId: firstTab.id,
  };
}

export function addDeviceTab(state: WorkspaceState, name?: string): WorkspaceState {
  const now = new Date().toISOString();
  const tab: DeviceTab = {
    id: uuid(),
    name: name?.trim() || `设备标签页 ${state.deviceTabs.length + 1}`,
    createdAt: now,
  };
  return {
    ...state,
    deviceTabs: [...state.deviceTabs, tab],
    activeTabId: tab.id,
    updatedAt: now,
  };
}

export function renameDeviceTab(
  state: WorkspaceState,
  tabId: string,
  name: string,
): WorkspaceState {
  return {
    ...state,
    deviceTabs: state.deviceTabs.map((tab) =>
      tab.id === tabId ? { ...tab, name: name.trim() || tab.name } : tab,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function removeDeviceTab(state: WorkspaceState, tabId: string): WorkspaceState {
  if (state.deviceTabs.length <= 1) return state;
  const remainingTabs = state.deviceTabs.filter((tab) => tab.id !== tabId);
  return {
    ...state,
    deviceTabs: remainingTabs,
    evidence: state.evidence.filter((item) => item.deviceTabId !== tabId),
    activeTabId: state.activeTabId === tabId ? remainingTabs[0].id : state.activeTabId,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 导入文件字节，返回内容哈希记录。
 * 相同字节（同哈希）只保留一条 FileRecord，重复上传即“重复引用”，
 * 但不会产生重复附件副本。
 */
export async function registerFile(
  state: WorkspaceState,
  bytes: Uint8Array,
  fileName: string,
  mediaType: string,
): Promise<{ state: WorkspaceState; record: FileRecord; duplicated: boolean }> {
  const hash = await sha256Hex(bytes);
  const existing = state.files[hash];
  if (existing) {
    return { state, record: existing, duplicated: true };
  }
  const record: FileRecord = {
    id: hash,
    fileName,
    mediaType: mediaType || 'application/octet-stream',
    sizeBytes: bytes.length,
    sha256: hash,
    importedAt: new Date().toISOString(),
  };
  return {
    state: { ...state, files: { ...state.files, [hash]: record }, updatedAt: record.importedAt },
    record,
    duplicated: false,
  };
}

export interface EvidenceInput {
  deviceTabId: string;
  title: string;
  description: string;
  attachmentIds: string[];
}

export function addEvidence(state: WorkspaceState, input: EvidenceInput): WorkspaceState {
  const now = new Date().toISOString();
  const item: Evidence = {
    id: uuid(),
    deviceTabId: input.deviceTabId,
    title: input.title.trim() || '未命名证据',
    description: input.description.trim(),
    attachmentIds: dedupeIds(input.attachmentIds),
    createdAt: now,
    updatedAt: now,
  };
  return { ...state, evidence: [...state.evidence, item], updatedAt: now };
}

export function updateEvidence(
  state: WorkspaceState,
  evidenceId: string,
  patch: Partial<EvidenceInput>,
): WorkspaceState {
  const now = new Date().toISOString();
  return {
    ...state,
    evidence: state.evidence.map((item) =>
      item.id === evidenceId
        ? {
            ...item,
            ...patch,
            title: patch.title !== undefined ? patch.title.trim() || item.title : item.title,
            description:
              patch.description !== undefined ? patch.description.trim() : item.description,
            attachmentIds: patch.attachmentIds
              ? dedupeIds(patch.attachmentIds)
              : item.attachmentIds,
            updatedAt: now,
          }
        : item,
    ),
    updatedAt: now,
  };
}

export function removeEvidence(state: WorkspaceState, evidenceId: string): WorkspaceState {
  return {
    ...state,
    evidence: state.evidence.filter((item) => item.id !== evidenceId),
    updatedAt: new Date().toISOString(),
  };
}

function dedupeIds(ids: string[]): string[] {
  return Array.from(new Set(ids));
}

/** 依据清单内容重新计算摘要，作为摘要失配检测的基准。 */
export function computeSummary(
  deviceTabs: DeviceTab[],
  files: FileRecord[] | Record<string, FileRecord>,
  evidence: Evidence[],
): PackageSummary {
  const fileList = Array.isArray(files) ? files : Object.values(files);
  const referenced = new Set<string>();
  for (const item of evidence) {
    for (const id of item.attachmentIds) referenced.add(id);
  }
  const referencedRecords = fileList.filter((file) => referenced.has(file.id));
  return {
    deviceTabCount: deviceTabs.length,
    evidenceCount: evidence.length,
    attachmentCount: referencedRecords.length,
    totalAttachmentBytes: referencedRecords.reduce((sum, file) => sum + file.sizeBytes, 0),
  };
}

/** 由工作区构建可写入包的清单。 */
export function buildManifest(
  state: WorkspaceState,
  generator = 'offline-evidence-collector/1.0',
): Manifest {
  const files = Object.values(state.files).sort((a, b) => a.id.localeCompare(b.id));
  const evidence = [...state.evidence].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const deviceTabs = [...state.deviceTabs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    schemaVersion: SCHEMA_VERSION,
    packageId: uuid(),
    createdAt: new Date().toISOString(),
    sourceWorkspaceId: state.workspaceId,
    generator,
    deviceTabs,
    files,
    evidence,
    summary: computeSummary(deviceTabs, files, evidence),
  };
}
