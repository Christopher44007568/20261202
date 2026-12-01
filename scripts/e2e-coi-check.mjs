import { chromium } from 'playwright'

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:4173/'
let failures = 0
const pageErrors = []

function check(name, condition, detail = '') {
  if (condition) console.log(`  ✓ ${name}`)
  else {
    failures += 1
    console.error(`  ✗ ${name} ${detail}`)
  }
}

async function runWaiverPath(browser) {
  console.log('A. COI 矛盾 → 改为存在冲突 + 豁免继续 → 成功提交')
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' })
  const page = await context.newPage()
  page.on('pageerror', (error) => pageErrors.push(`waiver: ${error.message}`))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForSelector('.app-item')
  await page.waitForSelector('.coi-contradiction')

  await page.locator('.decl-option', { hasText: '我声明存在利益冲突' }).click()
  await page.waitForTimeout(200)
  const typeChecks = await page.locator('.type-check.checked').count()
  check('自动勾选核查命中的冲突类型（≥2）', typeChecks >= 2, `got ${typeChecks}`)

  await page.locator('.handling-card', { hasText: '豁免后继续评审' }).click()
  await page.locator('#waiver-ref').fill('JJ-COI-2026-031 / 评审组织组 周主任')
  await page.waitForTimeout(200)

  await page.locator('.submit-btn').click()
  await page.waitForSelector('.modal-panel:has-text("确认锁定并提交评审")', { timeout: 5000 })
  const confirmText = await page.locator('.modal-panel:has-text("确认锁定并提交评审")').textContent()
  check('确认框 COI 显示豁免继续', confirmText.includes('豁免继续'), confirmText.slice(0, 200))
  await page.locator('.modal-footer button:has-text("确认锁定提交")').click()
  await page.waitForSelector('.snapshot', { timeout: 8000 })
  const coiText = await page.locator('.snap-coi').textContent()
  check('提交快照记录冲突与豁免依据', coiText.includes('存在利益冲突') && coiText.includes('JJ-COI-2026-031'))
  check('app-004 提交后侧边栏为已提交 v1', (await page.locator('.app-item', { hasText: 'A-2026-004' }).locator('.badge').textContent()).includes('已提交 v1'))
  await page.screenshot({ path: new URL('../artifacts/e2e/08-coi-waiver.png', import.meta.url).pathname })
  await context.close()
}

async function runRecusalPath(browser) {
  console.log('B. COI 矛盾 → 申请回避 → 回避终态 → 撤销可恢复草稿')
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' })
  const page = await context.newPage()
  page.on('pageerror', (error) => pageErrors.push(`recusal: ${error.message}`))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForSelector('.app-item')
  await page.waitForSelector('.coi-contradiction')

  await page.locator('.decl-option', { hasText: '我声明存在利益冲突' }).click()
  await page.locator('.handling-card', { hasText: '申请回避' }).click()
  await page.locator('button:has-text("确认回避登记")').click()
  await page.waitForSelector('.recusal-panel', { timeout: 5000 })
  const recusalText = await page.locator('.recusal-panel').textContent()
  check('回避视图展示登记说明', recusalText.includes('已登记利益冲突回避') && recusalText.includes('同一任职单位'))
  check('回避后提交入口消失', await page.locator('.submit-btn').count() === 0)
  check('侧边栏 app-004 变为已回避', (await page.locator('.app-item', { hasText: 'A-2026-004' }).locator('.badge').textContent()).includes('已回避'))
  await page.screenshot({ path: new URL('../artifacts/e2e/09-coi-recusal.png', import.meta.url).pathname })

  await page.locator('.recusal-actions button:has-text("撤销回避登记")').click()
  await page.waitForSelector('.coi-panel', { timeout: 5000 })
  check('撤销回避后回到编辑面板且草稿保留', await page.locator('.submit-btn').count() === 1)
  check('原评分仍在（科学价值 28）', await page.locator('.dimension-card[data-dim-key="value"] .score-number').inputValue() === '28')
  await context.close()
}

const browser = await chromium.launch({ headless: true })
try {
  await runWaiverPath(browser)
  await runRecusalPath(browser)
  check('无页面异常', pageErrors.length === 0, pageErrors.join(' | '))
} catch (error) {
  failures += 1
  console.error('COI E2E 异常：', error)
} finally {
  await browser.close()
}

console.log('')
if (failures > 0) {
  console.error(`COI 验证失败：${failures} 项`)
  process.exit(1)
}
console.log('COI 两条路径验证全部通过 ✅')
