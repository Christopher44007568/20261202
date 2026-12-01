export type StageId = 'design' | 'prep' | 'run' | 'analysis' | 'archive'

export type Priority = 'high' | 'medium' | 'low'

export interface StageDefinition {
  id: StageId
  label: string
  kicker: string
  description: string
  color: string
  tint: string
}

export interface Person {
  id: string
  name: string
  initials: string
  role: string
  color: string
}

export interface ResearchTask {
  id: string
  code: string
  title: string
  summary: string
  stage: StageId
  assigneeId: string
  priority: Priority
  due: string
  dependsOn: string[]
  note: string
  noteDraft: string
  createdAt: string
}

export type NewTaskInput = Pick<
  ResearchTask,
  'title' | 'summary' | 'stage' | 'assigneeId' | 'priority' | 'due'
>

export interface BoardState {
  version: 1
  tasks: ResearchTask[]
}

export interface DragState {
  taskId: string
  fromStage: StageId
}

export interface DropTarget {
  stage: StageId
  beforeId: string | null
}
