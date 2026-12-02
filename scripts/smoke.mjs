import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4200'
const outDir = path.resolve('artifacts/run')
await mkdir(outDir, { recursive: true })

const checks = []
const consoleErrors = []
const pageErrors = []

function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
  locale: 'zh-CN',
})
const page = await context.newPage()
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})
page.on('pageerror', (error) => pageErrors.push(error.message))

try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  check('顶部标题渲染', await page.getByRole('heading', { name: '班次任务交接台' }).isVisible())
  check('默认角色为当班员', (await page.getByTestId('active-role-name').textContent())?.trim() === '当班员')
  check('空工作集引导可见', await page.getByTestId('empty-workspace').isVisible())
  await page.screenshot({ path: path.join(outDir, '01-empty.png'), fullPage: true })

  await page.getByTestId('demo-button').click()
  await page.getByTestId('merge-report').waitFor({ state: 'visible' })
  const reportText = await page.getByTestId('merge-report').innerText()
  check('首次导入新建 4 个事项', (await page.getByTestId('report-created').textContent()) === '4')
  check('报告含 4 条并入备注', reportText.includes('4\n并入备注'))
  check('报告含 5 个并入附件引用', reportText.includes('5\n并入附件引用'))
  check('首导未授权跳过为 0', (await page.getByTestId('report-skipped').textContent()) === '0')
  check('报告含 4 个事项决策', (await page.locator('.decision-row').count()) === 4)
  await page.screenshot({ path: path.join(outDir, '02-report.png'), fullPage: true })
  await page.getByTestId('close-report').click()

  check('看板已恢复', (await page.locator('[data-testid="task-board"]').count()) === 1)
  check('接收方自有任务保留', (await page.locator('[data-item-id]').count()) === 5)
  check(
    '仅同步事项以灰标呈现',
    await page.locator('[data-item-id="demo-task-pharmacy"] .takeover-no').isVisible(),
  )
  const columnCounts = await page.locator('.column-count').allTextContents()
  check('列计数为 2 / 2 / 1 / 0', columnCounts.join('/') === '2/2/1/0', columnCounts.join('/'))
  check('横幅显示接管来源', (await page.getByTestId('handover-banner').innerText()).includes('早班 · 周敏'))
  await page.screenshot({ path: path.join(outDir, '03-board.png'), fullPage: true })

  await page.locator('[data-item-id="demo-task-bed-check"]').click()
  const titleInput = page.getByTestId('task-title-input')
  await titleInput.fill('床位核对（晚班已改写保护）')
  await page.getByTestId('save-task').click()
  check(
    '卡片显示接收方改写后的标题',
    (await page.locator('[data-item-id="demo-task-bed-check"] .task-title').textContent())?.includes('晚班已改写保护'),
  )
  check(
    '卡片记录保护字段',
    (await page.locator('[data-item-id="demo-task-bed-check"]').getAttribute('data-protected-fields')) === 'title',
  )
  await page.screenshot({ path: path.join(outDir, '04-protected.png'), fullPage: true })

  await page.getByTestId('demo-button').click()
  await page.getByTestId('merge-report').waitFor({ state: 'visible' })
  check('重复导入新建数为 0', (await page.getByTestId('report-created').textContent()) === '0')
  check('重复导入更新数为 0', (await page.getByTestId('report-updated').textContent()) === '0')
  check('未授权跳过 1 项', (await page.getByTestId('report-skipped').textContent()) === '1')
  check('保护改写字段计数为 1', (await page.getByTestId('report-protected').textContent()) === '1')
  const repeatReport = await page.getByTestId('merge-report').innerText()
  check('重复导入并入备注为 0', repeatReport.includes('0\n并入备注'))
  check('重复导入并入附件为 0', repeatReport.includes('0\n并入附件引用'))
  check(
    '床位事项决策为 protected',
    (await page.locator('.decision-row[data-item-id="demo-task-bed-check"]').getAttribute('data-decision')) === 'protected',
  )
  await page.screenshot({ path: path.join(outDir, '05-reimport-report.png'), fullPage: true })
  await page.getByTestId('close-report').click()
  check(
    '关闭报告后标题仍受保护',
    (await page.locator('[data-item-id="demo-task-bed-check"] .task-title').textContent())?.includes('晚班已改写保护'),
  )

  const toastDetail = await page.locator('[data-testid="toast-success"]').last().innerText()
  check('Toast 汇总保护与跳过决策', toastDetail.includes('未授权跳过 1') && toastDetail.includes('保护接收方改写字段 1'))

  await page.getByTestId('role-switcher').selectOption('demo-role-morning')
  check(
    '已切换到早班 · 周敏',
    (await page.getByTestId('active-role-name').textContent())?.trim() === '早班 · 周敏',
  )
  check(
    '早班工作集含已完成事项',
    (await page.getByTestId('unfinished-count').textContent()) === '4',
  )

  await page.getByTestId('export-button').click()
  await page.getByTestId('export-dialog').waitFor({ state: 'visible' })
  const exportText = await page.getByTestId('export-dialog').innerText()
  check('导出范围显示 4 个未完成事项', exportText.includes('4\n事项'))
  check('导出预览包含备注与附件引用', exportText.includes('4\n备注') && exportText.includes('5\n附件引用'))
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('confirm-export').click()
  const download = await downloadPromise
  const exportPath = path.join(outDir, 'exported-package.json')
  await download.saveAs(exportPath)
  const exported = JSON.parse(await readFile(exportPath, 'utf8'))
  check('导出包 kind 与版本正确', exported.kind === 'shift-handover-package' && exported.formatVersion === 1)
  check('导出包含 4 事项 / 4 备注 / 5 附件引用', exported.items.length === 4 && exported.stats.notes === 4 && exported.stats.attachments === 5)
  check('导出包携带看板视图状态', exported.viewState.viewMode === 'board' && exported.viewState.statusFilter === 'unfinished')
  check('已完成的早班事项未导出', exported.items.every((item) => item.status !== 'done'))

  await page.getByTestId('new-role').click()
  await page.getByTestId('role-name-input').fill('第三角色 · 李宁')
  await page.getByTestId('confirm-create-role').click()
  check(
    '新角色初始为空工作集',
    (await page.getByTestId('active-role-name').textContent())?.trim() === '第三角色 · 李宁' &&
      (await page.getByTestId('empty-workspace').count()) === 1,
  )

  await page.getByTestId('import-button').click()
  await page.getByTestId('package-file-input').setInputFiles(exportPath)
  await page.getByTestId('package-preview').waitFor({ state: 'visible' })
  check('导出文件通过导入校验', (await page.getByTestId('package-preview').innerText()).includes('已校验'))
  await page.getByTestId('confirm-import').click()
  await page.getByTestId('merge-report').waitFor({ state: 'visible' })
  check('文件导入新建 4 事项', (await page.getByTestId('report-created').textContent()) === '4')
  await page.getByTestId('close-report').click()
  check('第三角色看板恢复 4 张卡片', (await page.locator('[data-testid="task-board"] [data-item-id]').count()) === 4)
  await page.screenshot({ path: path.join(outDir, '06-third-role.png'), fullPage: true })

  await page.reload({ waitUntil: 'networkidle' })
  check(
    '刷新后仍为第三角色',
    (await page.getByTestId('active-role-name').textContent())?.trim() === '第三角色 · 李宁',
  )
  check(
    '刷新后第三角色事项仍在',
    (await page.locator('[data-testid="task-board"] [data-item-id]').count()) === 4,
  )
  const storageExists = await page.evaluate(() =>
    Object.keys(localStorage).some((key) => key.includes('shift-handover-desk')),
  )
  check('localStorage 持久化角色与工作集', storageExists)

  await page.getByTestId('role-switcher').selectOption('demo-role-evening')
  check(
    '刷新后接收方改写标题仍受保护',
    (await page.locator('[data-item-id="demo-task-bed-check"] .task-title').textContent())?.includes('晚班已改写保护') &&
      (await page.locator('[data-item-id="demo-task-bed-check"]').getAttribute('data-protected-fields')) === 'title',
  )
  await page.screenshot({ path: path.join(outDir, '07-persisted-protection.png'), fullPage: true })
} finally {
  await context.close()
  await browser.close()
}

const failed = checks.filter((entry) => !entry.ok)
const result = {
  at: new Date().toISOString(),
  base,
  checks,
  pageErrors,
  consoleErrors,
}
await writeFile(path.join(outDir, 'smoke-result.json'), JSON.stringify(result, null, 2))
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
if (failed.length || pageErrors.length || consoleErrors.length) process.exitCode = 1
