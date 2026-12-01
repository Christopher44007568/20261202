export interface Reviewer {
  id: string
  name: string
  org: string
  cap: number
  completed: number
}

export interface Material {
  id: string
  title: string
  category: string
  required: number
}

export interface Avoidance {
  materialId: string
  reviewerId: string
  reason: string
}

export interface Assignment {
  materialId: string
  reviewerId: string
  manual: boolean
}

export interface PersistedState {
  version: number
  reviewers: Reviewer[]
  materials: Material[]
  avoidances: Avoidance[]
  assignments: Assignment[]
}
