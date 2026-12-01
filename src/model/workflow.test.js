import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createEdge,
  createInitialWorkflow,
  createNode,
  evaluateWorkflow,
} from './workflow.js'

test('示例工作流通过三类核心检查', () => {
  const result = evaluateWorkflow(createInitialWorkflow())
  assert.equal(result.errorCount, 0)
  assert.equal(result.warningCount, 0)
})

test('能独立诊断重复分支名', () => {
  const workflow = createInitialWorkflow()
  workflow.edges = workflow.edges.map((edge) =>
    edge.id === 'e-tech' ? { ...edge, branchName: '设计线' } : edge,
  )
  const result = evaluateWorkflow(workflow)
  assert.ok(result.diagnostics.some((item) => item.code === 'duplicate-branch-name'))
})

test('能独立诊断遗漏汇合', () => {
  const workflow = createInitialWorkflow()
  const extraEnd = createNode('end', { id: 'tech-end', title: '技术独立结束' })
  workflow.nodes.push(extraEnd)
  workflow.edges = workflow.edges
    .filter((edge) => edge.id !== 'e-tech-merge')
    .concat(createEdge('tech', extraEnd.id))
  const result = evaluateWorkflow(workflow)
  assert.ok(result.diagnostics.some((item) => item.code === 'missing-merge'))
})

test('能独立诊断没有出口的分支', () => {
  const workflow = createInitialWorkflow()
  const deadEnd = createNode('manual', { id: 'dead-end', title: '等待外部反馈' })
  workflow.nodes.push(deadEnd)
  workflow.edges = workflow.edges
    .filter((edge) => edge.id !== 'e-design-merge')
    .concat(createEdge('design', deadEnd.id))
  const result = evaluateWorkflow(workflow)
  assert.ok(result.diagnostics.some((item) => item.code === 'missing-branch-exit'))
})

test('取消出口被视为有效终止，不误报遗漏汇合', () => {
  const workflow = createInitialWorkflow()
  workflow.edges = workflow.edges
    .filter((edge) => edge.id !== 'e-tech-merge')
    .concat(createEdge('tech', 'cancel'))
  const result = evaluateWorkflow(workflow)
  assert.ok(!result.diagnostics.some((item) => item.code === 'missing-merge'))
  assert.ok(!result.diagnostics.some((item) => item.code === 'missing-branch-exit'))
})
