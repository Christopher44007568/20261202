import type { DeviceTab, Evidence, FileRecord, Manifest, PackageSummary } from './types';
import { SCHEMA_VERSION } from './types';

export function makeTab(id: string, name = `设备-${id}`): DeviceTab {
  return { id, name, createdAt: `2026-01-01T00:00:0${id.slice(-1)}.000Z` };
}

export function makeFile(id: string, sizeBytes: number, fileName?: string): FileRecord {
  return {
    id,
    fileName: fileName ?? `file-${id.slice(0, 6)}.bin`,
    mediaType: 'application/octet-stream',
    sizeBytes,
    sha256: id,
    importedAt: '2026-01-01T00:00:00.000Z',
  };
}

export function makeEvidence(
  id: string,
  deviceTabId: string,
  attachmentIds: string[] = [],
  patch: Partial<Evidence> = {},
): Evidence {
  return {
    id,
    deviceTabId,
    title: `证据-${id}`,
    description: `说明-${id}`,
    attachmentIds,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...patch,
  };
}

export function makeManifest(
  packageId: string,
  parts: {
    deviceTabs: DeviceTab[];
    files: FileRecord[];
    evidence: Evidence[];
    summary?: PackageSummary;
  },
): Manifest {
  return {
    schemaVersion: SCHEMA_VERSION,
    packageId,
    createdAt: '2026-01-03T00:00:00.000Z',
    sourceWorkspaceId: `ws-${packageId}`,
    generator: 'test',
    deviceTabs: parts.deviceTabs,
    files: parts.files,
    evidence: parts.evidence,
    summary:
      parts.summary ?? {
        deviceTabCount: parts.deviceTabs.length,
        evidenceCount: parts.evidence.length,
        attachmentCount: parts.files.length,
        totalAttachmentBytes: parts.files.reduce((sum, file) => sum + file.sizeBytes, 0),
      },
  };
}

export function blobOf(size: number, seed = 1): Uint8Array {
  return Uint8Array.from({ length: size }, (_, index) => (index * 7 + seed) & 0xff);
}
