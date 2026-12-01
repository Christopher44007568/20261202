// 端到端验证：渲染、键盘编辑、撤销一致性、刷新持久化、跨标签页同步。
import { chromium } from 'playwright'

const BASE = 'http://localhost:5173'
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok, extra })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`)
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
const page = await context.newPage()
await page.goto(BASE)
await page.evaluate(() => localStorage.clear()) // 保证可重复运行
await page.reload()
await page.waitForSelector('.gnode', { timeout: 10000 })

// 1. 种子图渲染 + 视口裁剪生效
const hud = await page.textContent('.hud')
check('500 节点种子图渲染', hud.includes('节点 500'), hud)
const visible = Number((hud.match(/可见 (\d+)/) || [])[1])
check('视口裁剪生效（可见 < 总数）', visible > 0 && visible < 500, `visible=${visible}`)

// 2. 键盘：Tab 选中，Alt+方向移动，Ctrl+Z 撤销后位置一致
await page.keyboard.press('Tab')
const posOf = async () =>
  page.evaluate(() => {
    const sel = document.querySelector('.gnode.selected')
    return sel ? sel.getAttribute('transform') : null
  })
const before = await posOf()
check('Tab 选中节点', before !== null, before)
await page.keyboard.press('Alt+ArrowRight')
const moved = await posOf()
check('Alt+方向键移动节点', before !== moved, `${before} -> ${moved}`)
await page.keyboard.press('Control+z')
const restored = await posOf()
check('撤销后布局一致', restored === before, `${restored} vs ${before}`)

// 3. 删除节点：仅下游重算，其他检测记录保留
const recordCountBefore = await page.evaluate(() => {
  const s = window.__store
  return s.nodes.reduce((acc, n) => acc + (n.records ? n.records.length : 0), 0)
})
const statusBefore = await page.evaluate(() => window.__statuses.value.get('n0'))
await page.evaluate(() => window.__actions.deleteNode('n0'))
const recordCountAfter = await page.evaluate(() =>
  window.__store.nodes.reduce((acc, n) => acc + (n.records ? n.records.length : 0), 0)
)
check('删除节点后其他检测记录保留', recordCountBefore === recordCountAfter, `${recordCountBefore} -> ${recordCountAfter}`)
const nodeGone = await page.evaluate(() => !window.__store.nodes.some((n) => n.id === 'n0'))
check('节点已删除', nodeGone)
await page.evaluate(() => window.__actions.undo())
const nodeBack = await page.evaluate(() => window.__store.nodes.some((n) => n.id === 'n0'))
const statusRestored = await page.evaluate(() => window.__statuses.value.get('n0'))
check('撤销删除后节点与状态一致', nodeBack && statusRestored === statusBefore, `${statusBefore} -> ${statusRestored}`)

// 4. 诊断面板存在四类分组
const diagText = await page.textContent('.diag')
check(
  '四类诊断分组齐全',
  ['环', '缺失输入', '过期替代料', '被阻断路径'].every((t) => diagText.includes(t))
)
check('关键路径已计算', diagText.includes('关键路径'), diagText.split('\n')[0])

// 5. 刷新持久化：删除 n1 后刷新仍存在删除结果
await page.evaluate(() => window.__actions.deleteNode('n1'))
await page.waitForTimeout(400) // 等待防抖保存
await page.reload()
await page.waitForSelector('.gnode')
const persisted = await page.evaluate(() => !window.__store.nodes.some((n) => n.id === 'n1'))
check('刷新后删除结果持久化', persisted)

// 6. 跨标签页并发同步
const page2 = await context.newPage()
await page2.goto(BASE)
await page2.waitForSelector('.gnode')
await page.evaluate(() => window.__actions.deleteNode('n2'))
await page.waitForTimeout(600)
const synced = await page2.evaluate(() => !window.__store.nodes.some((n) => n.id === 'n2'))
check('跨标签页并发同步', synced)
const notice = await page2.textContent('.bar')
check('同步提示可见', notice.includes('已同步'), '')

await page.screenshot({ path: 'artifacts/e2e-overview.png', fullPage: false })
await browser.close()

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} 通过`)
process.exit(failed.length ? 1 : 0)
