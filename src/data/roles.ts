import type { Role, ViewState } from '../types'

export const DEFAULT_VIEW: ViewState = {
  query: '',
  statusFilter: 'unfinished',
  priorityFilter: 'all',
  tagFilter: null,
  sort: 'dueAsc',
  viewMode: 'board',
  selectedTaskId: null,
}

export const DEMO_ROLES: Role[] = [
  {
    id: 'demo-role-on-duty',
    name: '当班员',
    shortName: '当',
    shift: 'custom',
    color: 'amber',
  },
  {
    id: 'demo-role-evening',
    name: '晚班 · 陈睿',
    shortName: '夜',
    shift: 'evening',
    color: 'orange',
  },
  {
    id: 'demo-role-morning',
    name: '早班 · 周敏',
    shortName: '早',
    shift: 'morning',
    color: 'amber',
  },
]

export const ROLE_COLORS: Role['color'][] = [
  'amber',
  'orange',
  'green',
  'blue',
  'purple',
]
