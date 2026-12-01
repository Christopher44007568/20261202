import { computed, ref, watch } from 'vue'
import { NODE_TYPES, seedFilters, seedNodes, seedRelations } from '../data/seed'
import { cloneValue, createId } from '../lib/argumentGraph'

const STORAGE_KEY = 'argument-atlas.workspace.v1'
const HISTORY_LIMIT = 40

function loadWorkspace() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (
      Array.isArray(saved?.nodes) &&
      Array.isArray(saved?.relations) &&
      saved.nodes.every((node) => node.id && node.type && Number.isFinite(node.x))
    ) {
      return {
        nodes: saved.nodes,
        relations: saved.relations,
        filters: {
          ...seedFilters,
          ...saved.filters,
        },
      }
    }
  } catch {
    // A malformed local draft should not prevent the editor from opening.
  }
  return {
    nodes: cloneValue(seedNodes),
    relations: cloneValue(seedRelations),
    filters: cloneValue(seedFilters),
  }
}

export function useArgumentWorkspace() {
  const initial = loadWorkspace()
  const nodes = ref(initial.nodes)
  const relations = ref(initial.relations)
  const filters = ref(initial.filters)
  const undoStack = ref([])
  const redoStack = ref([])
  const lastSavedAt = ref(new Date())

  const canUndo = computed(() => undoStack.value.length > 0)
  const canRedo = computed(() => redoStack.value.length > 0)
  const undoLabel = computed(() => undoStack.value.at(-1)?.label || '')

  function currentSnapshot() {
    return {
      nodes: cloneValue(nodes.value),
      relations: cloneValue(relations.value),
    }
  }

  function capture(label) {
    undoStack.value.push({ label, ...currentSnapshot() })
    if (undoStack.value.length > HISTORY_LIMIT) undoStack.value.shift()
    redoStack.value = []
  }

  function restore(snapshot) {
    nodes.value = cloneValue(snapshot.nodes)
    relations.value = cloneValue(snapshot.relations)
  }

  function undo() {
    const snapshot = undoStack.value.pop()
    if (!snapshot) return ''
    redoStack.value.push({ label: snapshot.label, ...currentSnapshot() })
    restore(snapshot)
    return snapshot.label
  }

  function redo() {
    const snapshot = redoStack.value.pop()
    if (!snapshot) return ''
    undoStack.value.push({ label: snapshot.label, ...currentSnapshot() })
    restore(snapshot)
    return snapshot.label
  }

  function addNode(type, position = {}) {
    capture(`添加${NODE_TYPES[type]?.label || '节点'}`)
    const offset = nodes.value.length % 4
    const node = {
      id: createId(type),
      type,
      title: type === 'claim'
        ? '新的主张'
        : type === 'evidence'
          ? '新的证据'
          : type === 'rebuttal'
            ? '新的反驳'
            : '新的限定条件',
      body: '点击右侧属性面板补充说明。',
      x: position.x ?? 450 + offset * 38,
      y: position.y ?? 150 + offset * 42,
      width: 236,
      height: 112,
    }
    nodes.value.push(node)
    return node
  }

  function removeNode(nodeId) {
    const attached = relations.value.filter(
      (relation) => relation.from === nodeId || relation.to === nodeId,
    )
    relations.value = relations.value.filter(
      (relation) => relation.from !== nodeId && relation.to !== nodeId,
    )
    nodes.value = nodes.value.filter((node) => node.id !== nodeId)
    return attached.length
  }

  function removeRelation(relationId) {
    relations.value = relations.value.filter((relation) => relation.id !== relationId)
  }

  function addRelations(newRelations) {
    relations.value.push(...newRelations)
  }

  function restoreSeed() {
    capture('恢复示例')
    nodes.value = cloneValue(seedNodes)
    relations.value = cloneValue(seedRelations)
  }

  let saveTimer
  watch(
    [nodes, relations, filters],
    () => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            nodes: nodes.value,
            relations: relations.value,
            filters: filters.value,
          }),
        )
        lastSavedAt.value = new Date()
      }, 180)
    },
    { deep: true },
  )

  return {
    nodes,
    relations,
    filters,
    canUndo,
    canRedo,
    undoLabel,
    lastSavedAt,
    capture,
    undo,
    redo,
    addNode,
    removeNode,
    removeRelation,
    addRelations,
    restoreSeed,
  }
}
