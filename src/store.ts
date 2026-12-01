import { computed, reactive, watch } from 'vue'
import type { Assignment, PersistedState } from './types'
import { seedAvoidances, seedMaterials, seedReviewers } from './data/seed'

const STORAGE_KEY = 'review-load-allocator:v1'

function loadPersisted(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedState
    if (parsed.version !== 1) return null
    return parsed
  } catch {
    return null
  }
}

function seedState(): PersistedState {
  return {
    version: 1,
    reviewers: structuredClone(seedReviewers),
    materials: structuredClone(seedMaterials),
    avoidances: structuredClone(seedAvoidances),
    assignments: [],
  }
}

export const state = reactive<PersistedState>(loadPersisted() ?? seedState())

watch(
  state,
  (value) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  },
  { deep: true },
)

export function isAvoided(materialId: string, reviewerId: string): boolean {
  return state.avoidances.some(
    (a) => a.materialId === materialId && a.reviewerId === reviewerId,
  )
}

export function assignedCount(reviewerId: string): number {
  return state.assignments.filter((a) => a.reviewerId === reviewerId).length
}

export function totalLoad(reviewerId: string): number {
  const reviewer = state.reviewers.find((r) => r.id === reviewerId)
  return (reviewer?.completed ?? 0) + assignedCount(reviewerId)
}

export function remainingCapacity(reviewerId: string): number {
  const reviewer = state.reviewers.find((r) => r.id === reviewerId)
  if (!reviewer) return 0
  return reviewer.cap - assignedCount(reviewerId)
}

export function assignmentsOf(materialId: string): Assignment[] {
  return state.assignments.filter((a) => a.materialId === materialId)
}

export interface Candidate {
  id: string
  name: string
  org: string
  eligible: boolean
  reason: string
  assigned: number
  completed: number
  cap: number
}

export function candidatesFor(materialId: string, slotReviewerId?: string): Candidate[] {
  const currentIds = assignmentsOf(materialId)
    .map((a) => a.reviewerId)
    .filter((id) => id !== slotReviewerId)
  return state.reviewers.map((r) => {
    let eligible = true
    let reason = ''
    if (isAvoided(materialId, r.id)) {
      eligible = false
      reason = '回避'
    } else if (currentIds.includes(r.id)) {
      eligible = false
      reason = '已在审本材料'
    } else if (remainingCapacity(r.id) <= 0) {
      eligible = false
      reason = '已达上限'
    }
    return {
      id: r.id,
      name: r.name,
      org: r.org,
      eligible,
      reason,
      assigned: assignedCount(r.id),
      completed: r.completed,
      cap: r.cap,
    }
  })
}

export function autoAllocate(): void {
  const assignments: Assignment[] = []
  const load = new Map<string, number>()
  for (const r of state.reviewers) {
    load.set(r.id, r.completed)
  }
  const materials = [...state.materials].sort((a, b) => {
    const av = (m: typeof a) =>
      state.avoidances.filter((x) => x.materialId === m.id).length
    return av(b) - av(a)
  })
  for (const material of materials) {
    const picked = new Set<string>()
    for (let slot = 0; slot < material.required; slot++) {
      const pool = state.reviewers
        .filter(
          (r) =>
            !picked.has(r.id) &&
            !isAvoided(material.id, r.id) &&
            (load.get(r.id) ?? 0) - r.completed < r.cap,
        )
        .sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))
      const chosen = pool[0]
      if (!chosen) break
      picked.add(chosen.id)
      load.set(chosen.id, (load.get(chosen.id) ?? 0) + 1)
      assignments.push({ materialId: material.id, reviewerId: chosen.id, manual: false })
    }
  }
  state.assignments = assignments
}

export function replaceReviewer(
  materialId: string,
  oldReviewerId: string,
  newReviewerId: string,
): boolean {
  const candidate = candidatesFor(materialId, oldReviewerId).find(
    (c) => c.id === newReviewerId,
  )
  if (!candidate || !candidate.eligible) return false
  const index = state.assignments.findIndex(
    (a) => a.materialId === materialId && a.reviewerId === oldReviewerId,
  )
  if (index < 0) return false
  state.assignments.splice(index, 1, {
    materialId,
    reviewerId: newReviewerId,
    manual: true,
  })
  return true
}

export function unassign(materialId: string, reviewerId: string): void {
  const index = state.assignments.findIndex(
    (a) => a.materialId === materialId && a.reviewerId === reviewerId,
  )
  if (index >= 0) state.assignments.splice(index, 1)
}

export function resetAll(): void {
  const fresh = seedState()
  state.reviewers = fresh.reviewers
  state.materials = fresh.materials
  state.avoidances = fresh.avoidances
  state.assignments = fresh.assignments
}

export const summary = computed(() => {
  const totalSlots = state.materials.reduce((sum, m) => sum + m.required, 0)
  const filled = state.assignments.length
  const fullyStaffed = state.materials.filter(
    (m) => assignmentsOf(m.id).length >= m.required,
  ).length
  return { totalSlots, filled, fullyStaffed, materials: state.materials.length }
})
