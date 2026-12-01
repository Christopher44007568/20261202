import { describe, expect, it } from 'vitest'
import type { Decision, ScheduleVersion, Task } from '../src/types'
import { buildWorkingVersion, diffVersions, isOutstanding } from '../src/lib/diff'

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    title: overrides.id,
    assignee: '张三',
    resource: '资源 1',
    start: '2026-12-01',
    end: '2026-12-02',
    dependsOn: [],
    ...overrides
  }
}

function makeVersion(id: string, tasks: Task[]): ScheduleVersion {
  return { id, name: id, createdAt: '2026-12-01T00:00:00.000Z', tasks }
}

describe('diffVersions 基础分类', () => {
  it('识别新增、删除与移动（人员/资源/时间/依赖）', () => {
    const baseline = makeVersion('old', [
      makeTask({ id: 'A', title: '保持不变' }),
      makeTask({ id: 'B', assignee: '李四', start: '2026-12-03', end: '2026-12-04' }),
      makeTask({ id: 'C', resource: '旧设备', dependsOn: [] })
    ])
    const candidate = makeVersion('new', [
      makeTask({ id: 'A', title: '保持不变' }),
      // B 在新版本中被删除
      makeTask({ id: 'C', resource: '新设备', dependsOn: ['A'] }),
      makeTask({ id: 'D' })
    ])

    const { changes, stats } = diffVersions(baseline, candidate)
    const byId = new Map(changes.map((change) => [change.taskId, change]))

    expect(byId.get('A')).toBeUndefined()
    expect(byId.get('D')?.kind).toBe('added')
    expect(stats.removed).toBe(1)
    expect(changes.find((change) => change.taskId === 'B' && change.kind === 'removed')).toBeDefined()

    const movedC = byId.get('C')
    expect(movedC?.kind).toBe('moved')
    expect(movedC?.changedFields).toEqual(expect.arrayContaining(['resource', 'dependsOn']))

    const removedB = changes.find((change) => change.taskId === 'B' && change.kind === 'removed')
    expect(removedB?.oldTask?.assignee).toBe('李四')
  })
})

describe('依赖冲突与传导', () => {
  it('移动一个依赖任务后，只有实际违反约束的受影响项进入冲突', () => {
    const baseline = makeVersion('old', [
      makeTask({ id: 'P', start: '2026-12-01', end: '2026-12-02' }),
      makeTask({ id: 'X', start: '2026-12-03', end: '2026-12-04', dependsOn: ['P'] }),
      makeTask({ id: 'Y', start: '2026-12-05', end: '2026-12-06', dependsOn: ['X'] })
    ])
    const candidate = makeVersion('new', [
      // P 后移到 12-05 ~ 12-06
      makeTask({ id: 'P', start: '2026-12-05', end: '2026-12-06' }),
      // X 仍在 12-03 开始，早于 P 的新结束日 -> 冲突
      makeTask({ id: 'X', start: '2026-12-03', end: '2026-12-04', dependsOn: ['P'] }),
      // Y 自身安排完全没变，仅因上游移动被传导：无冲突，仅标记依赖传导
      makeTask({ id: 'Y', start: '2026-12-05', end: '2026-12-06', dependsOn: ['X'] })
    ])

    const { changes, stats } = diffVersions(baseline, candidate)
    const byId = new Map(changes.map((change) => [change.taskId, change]))

    const x = byId.get('X')
    expect(x?.conflicts).toHaveLength(1)
    expect(x?.conflicts[0]?.predecessorId).toBe('P')

    const y = byId.get('Y')
    expect(y?.conflicts).toHaveLength(0)
    expect(y?.dependencyAffected).toBe(true)
    expect(y?.kind).toBe('unchanged')

    expect(stats.conflict).toBe(1)
    expect(stats.affected).toBeGreaterThan(0)
  })

  it('标记旧版本中已经存在的冲突为既存冲突', () => {
    const baseline = makeVersion('old', [
      makeTask({ id: 'P', start: '2026-12-05', end: '2026-12-06' }),
      makeTask({ id: 'X', start: '2026-12-03', end: '2026-12-04', dependsOn: ['P'] })
    ])
    const candidate = makeVersion('new', [
      makeTask({ id: 'P', start: '2026-12-05', end: '2026-12-07' }),
      makeTask({ id: 'X', start: '2026-12-03', end: '2026-12-04', dependsOn: ['P'] })
    ])

    const { changes } = diffVersions(baseline, candidate)
    const x = changes.find((change) => change.taskId === 'X')
    expect(x?.conflicts[0]?.preExisting).toBe(true)
  })

  it('前置任务被删除导致悬空依赖时报告冲突', () => {
    const baseline = makeVersion('old', [
      makeTask({ id: 'P' }),
      makeTask({ id: 'X', dependsOn: ['P'] })
    ])
    const candidate = makeVersion('new', [makeTask({ id: 'X', dependsOn: ['P'] })])

    const { changes } = diffVersions(baseline, candidate)
    const x = changes.find((change) => change.taskId === 'X')
    expect(x?.conflicts[0]?.reason).toContain('不存在')
  })
})

describe('部分接受与再比较', () => {
  const baseline = makeVersion('old', [
    makeTask({ id: 'A', start: '2026-12-01', end: '2026-12-02' }),
    makeTask({ id: 'B', start: '2026-12-03', end: '2026-12-04' })
  ])
  const candidate = makeVersion('new', [
    makeTask({ id: 'A', start: '2026-12-10', end: '2026-12-11' }),
    makeTask({ id: 'B', start: '2026-12-20', end: '2026-12-21' })
  ])

  it('接受一项后工作版本采用新安排，其余保留旧安排且再比较只剩剩余差异', () => {
    const decisions: Record<string, Decision> = { A: 'accept' }
    const working = buildWorkingVersion(baseline, candidate, decisions)

    const taskA = working.tasks.find((task) => task.id === 'A')
    const taskB = working.tasks.find((task) => task.id === 'B')
    expect(taskA?.start).toBe('2026-12-10')
    expect(taskB?.start).toBe('2026-12-03')

    const rediff = diffVersions(working, candidate)
    const ids = rediff.changes.filter(isOutstanding).map((change) => change.taskId)
    expect(ids).toEqual(['B'])
  })

  it('保留旧安排与待协商都不会采用新排期', () => {
    const working = buildWorkingVersion(baseline, candidate, {
      A: 'keep',
      B: 'negotiate'
    })
    expect(working.tasks.map((task) => task.start)).toEqual(['2026-12-01', '2026-12-03'])

    const rediff = diffVersions(working, candidate)
    expect(rediff.changes.filter(isOutstanding)).toHaveLength(2)
  })

  it('原始版本对象不被工作版本构建过程修改', () => {
    const originalStart = baseline.tasks[0]!.start
    buildWorkingVersion(baseline, candidate, { A: 'accept' })
    expect(baseline.tasks[0]!.start).toBe(originalStart)
  })

  it('接受新增任务后该任务不再出现在剩余差异中', () => {
    const withAdded = makeVersion('new-extra', [
      ...candidate.tasks,
      makeTask({ id: 'C', start: '2026-12-22', end: '2026-12-23' })
    ])
    const working = buildWorkingVersion(baseline, withAdded, { C: 'accept' })
    const rediff = diffVersions(working, withAdded)
    expect(rediff.changes.map((change) => change.taskId)).not.toContain('C')
  })
})
