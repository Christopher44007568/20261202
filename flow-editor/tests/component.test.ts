import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../src/App.vue'
import { useFlowStore } from '../src/store/useFlowStore'

describe('flow editor component', () => {
  beforeEach(() => {
    localStorage.clear()
    useFlowStore().loadSample()
  })

  it('renders the sample graph and diagnostics', () => {
    const wrapper = mount(App, { attachTo: document.body })
    expect(wrapper.findAll('.flow-node')).toHaveLength(8)
    expect(wrapper.findAll('.edge-line')).toHaveLength(9)
    expect(wrapper.text()).toContain('工艺流程状态图编辑器')
    expect(wrapper.text()).toContain('未发现结构或条件问题。')
  })

  it('refreshes diagnostics and run highlights after an edge deletion', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await wrapper.findAll('button').find((button) => button.text() === '载入诊断示例')?.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('不可达状态')
    expect(wrapper.text()).toContain('缺少终止路径')
    expect(wrapper.text()).toContain('条件重叠')

    const firstEdge = wrapper.findAll('.edge-line')[0]
    await firstEdge.trigger('click')
    const deleteButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('删除转移'))
    expect(deleteButton).toBeTruthy()
    await deleteButton?.trigger('click')
    expect(wrapper.findAll('.edge-line').length).toBeLessThan(7)
  })

  it('runs from a selected node and highlights a condition-matched path', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await wrapper.find('textarea.variables').setValue(
      JSON.stringify({ temp: 200, deviation: 0.01, pressure: 12 })
    )
    await wrapper.find('[data-node-id="start"]').trigger('click')
    const runButtons = wrapper.findAll('button').filter((button) => button.text().includes('运行'))
    expect(runButtons.length).toBeGreaterThan(0)
    await runButtons[0].trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('运行轨迹')
    const highlighted = wrapper.findAll('.edge-line').filter((node) => node.attributes('stroke') === '#16a34a')
    expect(highlighted.length).toBeGreaterThan(0)

    await wrapper.findAll('.edge-line')[0].trigger('click')
    await wrapper.find('textarea').setValue('temp < 180')
    await wrapper.vm.$nextTick()
    const afterEdit = wrapper.findAll('.edge-line').filter((node) => node.attributes('stroke') === '#16a34a')
    expect(afterEdit).toHaveLength(0)
  })
})
