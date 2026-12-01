import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:4173/'
const SHOT_DIR = new URL('../artifacts/e2e/', import.meta.url)
mkdirSync(SHOT_DIR, { recursive: true })

let failures = 0
const pageErrors = []
const consoleErrors = []

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  ✓ ${name}`)
  } else {
    failures += 1
    console.error(`  ✗ ${name} ${detail}`)
  }
}

async function text(selector) {
  return (await selector.textContent())?.replace(/\s+/g, ' ').trim() ?? ''
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' })
const page = await context.newPage()
page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})

async function shot(name) {
  await page.screenshot({ path: new URL(`${name}.png`, SHOT_DIR).pathname, fullPage: false })
}

try {
  console.log('0. 打开应用')
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForSelector('.app-item', { timeout: 10000 })
  check('页面挂载无白屏', (await page.locator('#app').innerHTML()).length > 500)
  check('首批 6 份申请渲染', await page.locator('.app-item').count() === 6)
  check('默认选中种子 app-004', (await page.locator('.workspace-head .app-code-tag').textContent())?.includes('A-2026-004'))
  await shot('01-initial-app004')

  console.log('1. 种子状态徽标')
  const item001 = page.locator('.app-item', { hasText: 'A-2026-001' })
  const item004 = page.locator('.app-item', { hasText: 'A-2026-004' })
  const item006 = page.locator('.app-item', { hasText: 'A-2026-006' })
  check('app-001 显示已提交 v2', (await text(item001.locator('.badge'))).includes('已提交 v2'))
  check('app-006 显示已回避', (await text(item006.locator('.badge'))).includes('已回避'))
  check('app-004 有冲突待处理标记', await item004.locator('.flag-coi').count() === 1)

  console.log('2. COI 矛盾阻止提交（app-004）')
  await page.waitForSelector('.coi-contradiction')
  await page.locator('.submit-btn').click()
  await page.waitForTimeout(300)
  check('矛盾时不弹出确认框', await page.locator('.modal-panel:has-text("确认锁定并提交评审")').count() === 0)
  const actionText004 = await text(page.locator('.action-bar'))
  check('操作栏列出 COI 矛盾', actionText004.includes('矛盾'))
  check('操作栏显示问题数量', /\d+ 项问题/.test(actionText004))
  await shot('02-coi-contradiction')

  console.log('3. 越界分数阻止提交（app-003）')
  await page.locator('.app-item', { hasText: 'A-2026-003' }).click()
  await page.waitForSelector('.dim-invalid')
  const invalidCard = page.locator('.dimension-card[data-dim-key="value"]')
  check('value 维度标记越界', await invalidCard.locator('.score-state').textContent().then((t) => t?.includes('越界')))
  await page.locator('.submit-btn').click()
  await page.waitForTimeout(300)
  const actionText003 = await text(page.locator('.action-bar'))
  check('越界信息包含 35 与范围', actionText003.includes('35') && actionText003.includes('超出允许范围'))

  console.log('4. 缺失评分阻止提交（app-002）')
  await page.locator('.app-item', { hasText: 'A-2026-002' }).click()
  await page.waitForTimeout(200)
  await page.locator('.submit-btn').click()
  await page.waitForTimeout(300)
  const actionText002 = await text(page.locator('.action-bar'))
  check('缺少 plan 评分被列出', actionText002.includes('研究方案与技术路线') && actionText002.includes('尚未评分'))

  console.log('5. 发布规则 v2（创新性上限 25→20）')
  await page.locator('.topbar button:has-text("评分规则")').click()
  await page.waitForSelector('.modal-panel .dim-editor')
  const innovationMax = page.locator('.dim-editor').nth(1).locator('.number-grid input').nth(1)
  await innovationMax.fill('20')
  await page.locator('#change-note').fill('E2E：创新性满分调整为 20')
  const previewText = await text(page.locator('.diff-preview'))
  check('差异预览显示范围变更', previewText.includes('创新性') && previewText.includes('25') && previewText.includes('20'))
  await page.locator('.modal-footer button:has-text("发布新规则版本")').click()
  await page.waitForTimeout(500)
  const toastText = await text(page.locator('.toast-host'))
  check('发布提示 4 份受影响申请', toastText.includes('4 份受影响申请'), toastText)
  const reconfirmChip = page.locator('.filter-chip', { hasText: '待确认' })
  check('待确认筛选计数为 4', (await text(reconfirmChip)).replace(/\s/g, '').includes('4'))
  check('app-005（无评审数据）无规则标记', await page.locator('.app-item', { hasText: 'A-2026-005' }).locator('.flag-rule').count() === 0)
  await shot('03-rule-impact-sidebar')

  console.log('6. 已提交 app-001 受影响 → 修订为 v3（新规则）')
  await page.locator('.app-item', { hasText: 'A-2026-001' }).click()
  await page.waitForSelector('.rule-banner')
  const bannerText = await text(page.locator('.rule-banner'))
  check('横幅说明 v1→v2 受影响', bannerText.includes('v1') && bannerText.includes('v2'))
  await page.locator('.rule-banner button:has-text("按新规则发起修订")').click()
  await page.waitForSelector('.dimension-card')
  await page.waitForTimeout(200)
  check('旧分 22 在新上限 20 下越界', await page.locator('.dimension-card[data-dim-key="innovation"].dim-invalid').count() === 1)
  await page.locator('.dimension-card[data-dim-key="innovation"] .score-number').fill('18')
  await page.locator('.submit-btn').click()
  await page.waitForSelector('.modal-panel:has-text("确认锁定并提交评审")')
  const confirmText = await text(page.locator('.modal-panel:has-text("确认锁定并提交评审")'))
  check('确认框目标版本为 v3', confirmText.includes('v3'))
  await page.locator('.modal-footer button:has-text("确认锁定提交")').click()
  await page.waitForSelector('.readonly-banner')
  const snapshotBanner = await text(page.locator('.readonly-banner'))
  check('提交后展示 v3 只读快照', snapshotBanner.includes('v3'))
  await page.locator('header button:has-text("历史版本")').first().click()
  await page.waitForSelector('.version-item')
  check('历史版本共 3 个', await page.locator('.version-item').count() === 3)
  await page.locator('.version-item-head strong', { hasText: 'v1' }).click()
  await page.waitForTimeout(200)
  const v1Banner = await text(page.locator('.version-detail .readonly-banner'))
  check('v1 历史快照只读且可查看', v1Banner.includes('v1'))
  await shot('04-history-v1')
  await page.locator('.modal-header .modal-close').click()
  await page.waitForTimeout(200)

  console.log('7. 草稿申请确认新规则（app-002）')
  await page.locator('.app-item', { hasText: 'A-2026-002' }).click()
  await page.waitForSelector('.rule-banner')
  await page.locator('.rule-banner button:has-text("我已按新规则复核")').click()
  await page.waitForTimeout(300)
  check('确认后规则横幅消失', await page.locator('.rule-banner').count() === 0)
  await page.locator('.submit-btn').click()
  await page.waitForTimeout(300)
  check('缺分仍阻止提交', (await text(page.locator('.action-bar'))).includes('尚未评分'))

  console.log('8. 无数据申请 app-005 走完整提交并验证刷新恢复')
  await page.locator('.app-item', { hasText: 'A-2026-005' }).click()
  await page.waitForSelector('.start-card')
  await page.locator('.start-card button:has-text("创建评审草稿")').click()
  await page.waitForSelector('.dimension-card')
  const scores = [26, 19, 22, 17]
  for (let i = 0; i < 4; i += 1) {
    await page.locator('.score-number').nth(i).fill(String(scores[i]))
    await page.locator('.rationale-input').nth(i).fill(`第 ${i + 1} 维度的评分依据：材料论证充分、数据具体，符合该档次要求。`)
  }
  await page.locator('.comment-input').fill('E2E 综合评价：选题与方案完整，团队条件具备，建议资助。')
  await page.locator('.decl-option', { hasText: '我声明不存在利益冲突' }).click()
  await page.locator('.submit-btn').click()
  await page.waitForSelector('.modal-panel:has-text("确认锁定并提交评审")')
  await page.locator('.modal-footer button:has-text("确认锁定提交")').click()
  await page.waitForSelector('.snapshot')
  check('app-005 提交成功显示快照', (await text(page.locator('.readonly-banner'))).includes('v1'))
  const storedBeforeReload = await page.evaluate(() => window.localStorage.getItem('fund-review-workspace:v1')?.length ?? 0)
  check('localStorage 已持久化状态', storedBeforeReload > 1000)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.app-item')
  await page.waitForSelector('.snapshot', { timeout: 8000 })
  check('刷新后仍停留在 app-005 且 v1 快照恢复', (await text(page.locator('.readonly-banner'))).includes('v1'))
  check('刷新后侧边栏 app-005 为已提交', (await text(page.locator('.app-item', { hasText: 'A-2026-005' }).locator('.badge'))).includes('已提交'))
  await shot('05-after-reload-app005')

  console.log('9. 跨批次草稿切换不丢失（app-007 / app-008）')
  await page.selectOption('#batch-select', 'batch-2026-regional-02')
  await page.waitForTimeout(300)
  check('切换批次后列出 2 份申请', await page.locator('.app-item').count() === 2)
  await page.waitForSelector('.start-card')
  await page.locator('.start-card button:has-text("创建评审草稿")').click()
  await page.waitForSelector('.dimension-card')
  await page.locator('.score-number').nth(0).fill('12')
  await page.locator('.rationale-input').nth(0).fill('切换保留测试依据：该维度材料要点已核对。')
  await page.locator('.app-item', { hasText: 'B-2026-102' }).click()
  await page.waitForSelector('.comment-input')
  await page.locator('.submit-btn').click()
  await page.waitForSelector('.modal-panel:has-text("确认锁定并提交评审")')
  await page.locator('.modal-footer button:has-text("确认锁定提交")').click()
  await page.waitForSelector('.snapshot')
  check('app-008 种子完整草稿可提交', (await text(page.locator('.readonly-banner'))).includes('v1'))
  await page.locator('.app-item', { hasText: 'B-2026-101' }).click()
  await page.waitForSelector('.score-number')
  check('切回 app-007 分数保留为 12', await page.locator('.score-number').nth(0).inputValue() === '12')
  check('切回 app-007 评分依据保留', (await page.locator('.rationale-input').nth(0).inputValue()).includes('切换保留测试依据'))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.app-item')
  await page.waitForTimeout(400)
  const keptScore = await page.locator('.score-number').nth(0).inputValue().catch(() => '')
  check('刷新后 app-007 草稿分数仍在', keptScore === '12', `got ${keptScore}`)
  await shot('06-cross-batch-draft')

  console.log('10. 纯文案规则变更不再产生影响标记')
  await page.selectOption('#batch-select', 'batch-2026-info-01')
  await page.waitForTimeout(300)
  await page.locator('.topbar button:has-text("评分规则")').click()
  await page.waitForSelector('.modal-panel .dim-editor')
  await page.locator('#change-note').fill('仅更新说明文案')
  await page.locator('.modal-footer button:has-text("发布新规则版本")').click()
  await page.waitForTimeout(600)
  const toast2 = await text(page.locator('.toast-host'))
  check('文案版发布：仍有 2 份未同步实质变更的申请', toast2.includes('2 份受影响申请'), toast2.slice(0, 200))
  const reconfirmChip2 = page.locator('.filter-chip', { hasText: '待确认' })
  check('待确认筛选计数为 2（app-003/004）', (await text(reconfirmChip2)).replace(/\s/g, '').includes('2'))

  console.log('11. 运行时错误检查')
  check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '))
  if (consoleErrors.length) console.log('    console errors:', consoleErrors.slice(0, 5))
  await shot('07-final')
} catch (error) {
  failures += 1
  console.error('E2E 脚本异常：', error)
  console.error('页面异常:', pageErrors.join(' | ') || '无')
  console.error('控制台错误:', consoleErrors.slice(0, 8).join(' | ') || '无')
  await shot('99-error').catch(() => {})
} finally {
  await browser.close()
}

console.log('')
if (failures > 0) {
  console.error(`E2E 验证失败：${failures} 项`)
  process.exit(1)
}
console.log('端到端验证全部通过 ✅')
