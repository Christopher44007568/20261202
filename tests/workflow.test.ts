import { describe, expect, it } from 'vitest'
import type { Decision, ScheduleVersion, Task } from '../src/types'
import { buildWorkingVersion, diffVersions, isOutstanding } from '../src/lib/diff'
import { seedVersions } from '../src/lib/seed'

function chain(tasks: Task[]): ScheduleVersion[] {
  return [
    { id: 'base', name: 'base', createdAt: '', tasks },
    { id: 'cand', name: 'cand', createdAt: '', tasks: structuredClone(tasks) }
  ]
}

describe('端到端审阅流程（基于种子数据）', () => {
  it('初始差异：移动任务后仅违反约束的项进入冲突', () => {
    const [baseline, candidate] = seedVersions()
    const { changes, stats } = diffVersions(baseline!, candidate!)
    const byId = new Map(changes.map((change) => [change.taskId, change]))

    // T-003 未随 T-002 顺延，违反完成-开始约束
    expect(byId.get('T-003')?.conflicts).toHaveLength(1)
    // T-004 随链路顺延，约束仍然成立，不进入冲突
    expect(byId.get('T-004')?.conflicts).toHaveLength(0)
    // T-006 为新增，T-005 被删除
    expect(byId.get('T-006')?.kind).toBe('added')
    expect(changes.some((c) => c.taskId === 'T-005' && c.kind === 'removed')).toBe(true)

    expect(stats.conflict).toBe(1)
  })

  it('逐项接受后再比较，剩余差异逐轮收敛直至为空', () => {
    const [originalBaseline, candidate] = seedVersions()
    const baseline = structuredClone(originalBaseline!)
    const decisions: Record<string, Decision> = {}

    let outstanding = diffVersions(baseline, candidate!).changes.filter(isOutstanding)
    const initialCount = outstanding.length
    expect(initialCount).toBeGreaterThan(1)

    // 第一轮：接受第一项
    const firstId = outstanding[0]!.taskId
    decisions[firstId] = 'accept'
    let working = buildWorkingVersion(baseline, candidate!, decisions)
    outstanding = diffVersions(working, candidate!).changes.filter(isOutstanding)
    expect(outstanding.map((c) => c.taskId)).not.toContain(firstId)
    expect(outstanding.length).toBe(initialCount - 1)

    // 第二轮：其余项分别保留旧安排或待协商
    for (const change of outstanding) {
      decisions[change.taskId] = change.taskId.endsWith('3') ? 'negotiate' : 'keep'
    }
    working = buildWorkingVersion(baseline, candidate!, decisions)
    const finalDiff = diffVersions(working, candidate!)

    // 待协商/保留均未采用新安排，因此差异仍在，且决定可以反复修改
    expect(finalDiff.changes.filter(isOutstanding).length).toBe(initialCount - 1)

    // 全部改为接受后，工作版本与候选版本在有效差异上完全一致
    for (const id of Object.keys(decisions)) decisions[id] = 'accept'
    working = buildWorkingVersion(baseline, candidate!, decisions)
    const finalResult = diffVersions(working, candidate!)
    // 不再有任何新增/删除/移动：所有安排均已与候选版本一致
    expect(
      finalResult.changes.filter((change) => change.kind !== 'unchanged')
    ).toHaveLength(0)
    // 剩余行仅为候选版本自身仍存在的依赖冲突，需继续提示用户协商
    expect(finalResult.changes.every((change) => change.conflicts.length > 0)).toBe(true)
  })

  it('多轮工作版本构建不修改任何输入版本', () => {
    const [baseline, candidate] = seedVersions()
    const baselineSnapshot = structuredClone(baseline!)
    const candidateSnapshot = structuredClone(candidate!)

    buildWorkingVersion(baseline!, candidate!, { 'T-002': 'accept' })
    const working = buildWorkingVersion(baseline!, candidate!, {
      'T-002': 'keep',
      'T-003': 'negotiate'
    })
    buildWorkingVersion(working, candidate!, { 'T-003': 'accept' })

    expect(baseline).toEqual(baselineSnapshot)
    expect(candidate).toEqual(candidateSnapshot)
  })

  it('依赖链任务整体移动且全部顺延时不产生冲突', () => {
    const [base, cand] = chain([
      {
        id: 'P',
        title: 'P',
        assignee: 'a',
        resource: 'r',
        start: '2026-12-01',
        end: '2026-12-02',
        dependsOn: []
      },
      {
        id: 'Q',
        title: 'Q',
        assignee: 'a',
        resource: 'r',
        start: '2026-12-03',
        end: '2026-12-04',
        dependsOn: ['P']
      }
    ])
    cand!.tasks = [
      { ...cand!.tasks[0]!, start: '2026-12-10', end: '2026-12-11' },
      { ...cand!.tasks[1]!, start: '2026-12-12', end: '2026-12-13' }
    ]

    const result = diffVersions(base!, cand!)
    expect(result.stats.conflict).toBe(0)
    expect(result.changes.every((change) => change.conflicts.length === 0)).toBe(true)
  })
})
