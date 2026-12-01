import { CONCEPTS, RELATIONS, SOURCES } from "./data";
import { buildSnapshot } from "./model";

export const STORAGE_KEY = "zhiluo-concept-atlas-v1";
export const ALL_SOURCE_IDS = SOURCES.map((source) => source.id);
const conceptIds = new Set(CONCEPTS.map((concept) => concept.id));
const sourceIds = new Set(ALL_SOURCE_IDS);

function createSeedLog() {
  const now = Date.now();
  return {
    id: `log-${now}-seed`,
    type: "seed",
    at: now,
    title: "载入示例概念图谱",
    detail: `${CONCEPTS.length} 个概念、${RELATIONS.length} 条关系与 ${SOURCES.length} 个来源`,
    memberIds: [],
  };
}

export function createInitialState() {
  return {
    version: 1,
    groups: [],
    logs: [createSeedLog()],
    selectedSources: [...ALL_SOURCE_IDS],
    search: "",
    selectedId: null,
  };
}

function sanitizeGroups(groups) {
  if (!Array.isArray(groups)) return [];
  const claimed = new Set();
  const result = [];
  groups.forEach((rawGroup, index) => {
    if (!rawGroup || !Array.isArray(rawGroup.memberIds)) return;
    const memberIds = [...new Set(rawGroup.memberIds)].filter(
      (id) => conceptIds.has(id) && !claimed.has(id),
    );
    if (memberIds.length < 2) return;
    memberIds.forEach((id) => claimed.add(id));
    const canonicalId = memberIds.includes(rawGroup.canonicalId)
      ? rawGroup.canonicalId
      : memberIds[0];
    result.push({
      id: String(rawGroup.id || `g-restored-${index + 1}`),
      memberIds,
      canonicalId,
      createdAt: Number(rawGroup.createdAt) || Date.now(),
      updatedAt: Number(rawGroup.updatedAt) || Date.now(),
    });
  });
  return result;
}

function sanitizeLogs(logs, fallback) {
  if (!Array.isArray(logs)) return fallback;
  return logs
    .filter((log) => log && typeof log.id === "string" && typeof log.title === "string")
    .map((log) => ({
      id: log.id,
      type: ["merge", "split", "seed"].includes(log.type) ? log.type : "seed",
      at: Number(log.at) || Date.now(),
      title: log.title,
      detail: typeof log.detail === "string" ? log.detail : "",
      memberIds: Array.isArray(log.memberIds) ? log.memberIds : [],
    }));
}

export function loadWorkspaceState() {
  const initial = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return initial;
    return {
      version: 1,
      groups: sanitizeGroups(parsed.groups),
      logs: sanitizeLogs(parsed.logs, initial.logs),
      selectedSources: Array.isArray(parsed.selectedSources)
        ? [...new Set(parsed.selectedSources)].filter((id) => sourceIds.has(id))
        : [...ALL_SOURCE_IDS],
      search: typeof parsed.search === "string" ? parsed.search : "",
      selectedId: typeof parsed.selectedId === "string" ? parsed.selectedId : null,
    };
  } catch {
    return initial;
  }
}

export function persistWorkspaceState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Browsers may disable storage in private or restricted contexts.
  }
}

export function downloadSnapshot(state, view) {
  const snapshot = {
    ...buildSnapshot(CONCEPTS, RELATIONS, state.groups, state.logs, view),
    sources: SOURCES,
  };
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `zhiluo-concept-atlas-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return snapshot;
}
