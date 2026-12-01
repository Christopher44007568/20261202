// 本地端到端验证（不参与 npm test）：用系统中已缓存的 Playwright + Chromium 驱动真实页面。
// 运行：PLAYWRIGHT_BROWSERS_PATH=/home/hj/.cache/ms-playwright node scripts/e2e-verify.mjs
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/home/hj/.cache/ms-playwright';
const require = createRequire(import.meta.url);
const { chromium } = require('/tmp/ui-test/node_modules/playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shotDir = '/tmp/mig-verify';
await mkdir(shotDir, { recursive: true });
const PORT = 8124;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const rel = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = normalize(join(root, rel));
    if (!filePath.startsWith(root) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch (error) {
    res.writeHead(500);
    res.end(String(error));
  }
});

await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
console.log(`server on http://127.0.0.1:${PORT}/`);

const failures = [];
function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(`${name} ${detail}`);
    console.error(`  ✖ ${name} ${detail}`);
  }
}

// 在 SVG 边曲线中点处发送真实鼠标点击（命中 18px 透明热区）。
async function clickSvgEdge(page, edgeId) {
  const point = await page.evaluate((id) => {
    const path = document.querySelector(`graph-canvas svg [data-edge-id="${id}"] .mg-edge-path`);
    if (!path) return null;
    const p = path.getPointAtLength(path.getTotalLength() * 0.5);
    const client = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM());
    return { x: client.x, y: client.y };
  }, edgeId);
  if (!point) throw new Error(`未找到边 ${edgeId} 的路径`);
  await page.mouse.click(point.x, point.y);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

try {
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.migrationLab && document.querySelectorAll('graph-canvas svg [data-node-id]').length === 8, { timeout: 8000 });

  console.log('1. 初始渲染与默认精确断点');
  check('SVG 渲染 8 个版本节点', await page.locator('graph-canvas svg [data-node-id]').count() === 8);
  check('SVG 渲染 13 条脚本边', await page.locator('graph-canvas svg [data-edge-id]').count() === 13);
  const bpText = await page.locator('[data-breakpoint-panel]').textContent();
  check('断点面板包含精确断点文案', /精确断点/.test(bpText) && bpText.includes('v2.1.0') && bpText.includes('v3.0.0'));
  check('SVG 绘制 v21->v30 断点虚线', await page.locator('svg [data-breakpoint-edge="v21->v30"]').count() === 1);
  check('规划 Tab 徽标显示断点感叹号', (await page.locator('.mg-tab[data-tab="planner"] .mg-tab-count').textContent()) === '!');
  check('分析 Tab 徽标计数为 8', (await page.locator('.mg-tab[data-tab="analysis"] .mg-tab-count').textContent()) === '8');
  await page.screenshot({ path: join(shotDir, '01-initial-breakpoint.png') });

  console.log('2. 问题分析面板');
  await page.locator('.mg-tab[data-tab="analysis"]').click();
  await page.waitForSelector('[data-section="missing"]');
  check('缺失脚本计数 1', (await page.locator('[data-missing-count]').textContent()) === '1');
  check('缺失项为 v2.1.0 → v3.0.0', await page.locator('[data-section="missing"]').textContent().then((t) => t.includes('v2.1.0') && t.includes('v3.0.0')));
  check('分叉点 v12 卡片存在', await page.locator('[data-fork-node="v12"]').count() === 1);
  check('重复路径分组 6 组', await page.locator('[data-dup-group]').count() === 6);
  await page.screenshot({ path: join(shotDir, '02-analysis.png') });

  console.log('3. 重复路径 → 规划高亮');
  await page.locator('[data-dup-group]').first().click();
  await page.waitForSelector('.mg-tab.is-active[data-tab="planner"]');
  check('跳转规划后出现 2 条路径卡片', await page.locator('[data-path-card]').count() === 2);
  await page.waitForSelector('[data-path-card].is-selected');
  check('首条路径自动选中并高亮 4 条边', await page.locator('svg .mg-edge-group.is-active').count() === 4);
  check('高亮 5 个节点', await page.locator('svg .mg-node.is-active').count() === 5);
  await page.screenshot({ path: join(shotDir, '03-duplicate-paths.png') });

  console.log('4. 保存计划 → 删除脚本即时失效');
  await page.locator('[data-path-card].is-selected [data-action="save-plan"]').click();
  await page.waitForSelector('[data-saved-plan]');
  check('已保存计划状态为有效', (await page.locator('[data-saved-plan]').getAttribute('data-plan-status')) === 'active');
  await clickSvgEdge(page, 'u03');
  await page.waitForSelector('[data-inspector-edge="u03"]');
  check('点击边后切换到属性检查器', await page.locator('.mg-tab.is-active[data-tab="inspector"]').count() === 1);
  await page.locator('[data-inspector-edge="u03"] [data-action="delete-script"]').click();
  await page.waitForSelector('[data-invalidation-banner]');
  const bannerText = await page.locator('[data-invalidation-banner]').textContent();
  check('失效横幅点名被删脚本', bannerText.includes('003_rename_username.sql'));
  check('横幅说明路径立即失效', /失效/.test(bannerText));
  check('SVG 边数降为 12', await page.locator('graph-canvas svg [data-edge-id]').count() === 12);
  check('当前规划只剩热修复 1 条路径', await page.locator('[data-path-card]').count() === 1);
  check('剩余路径为 u03h>u04h', (await page.locator('[data-path-card]').getAttribute('data-key')) === 'u01>u02>u03h>u04h');
  await page.waitForSelector('[data-saved-plan][data-plan-status="invalid"]');
  const invalidReason = await page.locator('[data-saved-invalid-reason]').textContent();
  check('保存计划标记失效并列出缺失脚本', invalidReason.includes('003_rename_username.sql'));
  await page.screenshot({ path: join(shotDir, '04-delete-invalidation.png') });

  console.log('5. 撤销删除恢复');
  await page.locator('[data-action="undo-banner"]').click();
  await page.waitForFunction(() => document.querySelectorAll('graph-canvas svg [data-edge-id]').length === 13);
  check('撤销后边数恢复 13', await page.locator('graph-canvas svg [data-edge-id]').count() === 13);
  await page.waitForSelector('[data-saved-plan][data-plan-status="active"]');
  check('保存计划恢复有效', (await page.locator('[data-saved-plan]').getAttribute('data-plan-status')) === 'active');

  console.log('6. 补建断点脚本接通');
  await page.locator('[data-scenario="break"]').click();
  await page.waitForSelector('[data-breakpoint-panel]');
  await page.locator('[data-action="repair-missing"]').click();
  await page.waitForSelector('[data-modal-backdrop="script"]:not([hidden])');
  check('模态框预填源 v21', await page.locator('[data-modal-backdrop="script"] [data-field="script-from"]').inputValue() === 'v21');
  check('模态框预填目标 v30', await page.locator('[data-modal-backdrop="script"] [data-field="script-to"]').inputValue() === 'v30');
  await page.locator('[data-modal-backdrop="script"] [data-field="script-name"]').fill('005_migrate_v3.sql');
  await page.locator('[data-modal-form="script"] button[type="submit"]').click();
  await page.waitForSelector('[data-path-summary]');
  check('补建后断点标记消失', await page.locator('svg [data-breakpoint-edge]').count() === 0);
  check('补建后 v1→v30 有 2 条路径', await page.locator('[data-path-card]').count() === 2);
  await page.screenshot({ path: join(shotDir, '05-repaired.png') });

  console.log('7. 新增版本');
  await page.locator('[data-toolbar-action="add-version"]').click();
  await page.waitForSelector('[data-modal-backdrop="version"]:not([hidden])');
  await page.locator('[data-field="version-label"]').fill('v9.9.9');
  await page.locator('[data-modal-form="version"] button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelectorAll('graph-canvas svg [data-node-id]').length === 9);
  check('SVG 节点数变为 9', await page.locator('graph-canvas svg [data-node-id]').count() === 9);
  await page.locator('.mg-tab[data-tab="analysis"]').click();
  await page.waitForTimeout(120);
  check('新主线末端产生缺失段 v31 → v9.9.9', (await page.locator('[data-section="missing"]').textContent()).includes('v9.9.9'));
  await page.screenshot({ path: join(shotDir, '06-new-version.png') });

  console.log('8. 节点检查器与缩放');
  await page.locator('svg [data-node-id="v12"]').click();
  await page.waitForSelector('[data-inspector-node="v12"]');
  check('节点详情显示设为起点/目标按钮', await page.locator('[data-inspector-node="v12"] [data-action="set-start"]').count() === 1);
  const zoomBefore = await page.locator('[data-zoom-label]').textContent();
  await page.locator('[data-canvas-action="zoom-in"]').click();
  await page.locator('[data-canvas-action="zoom-in"]').click();
  const zoomAfter = await page.locator('[data-zoom-label]').textContent();
  check('缩放控件改变比例', zoomBefore !== zoomAfter, `${zoomBefore} -> ${zoomAfter}`);
  await page.locator('[data-canvas-action="fit"]').click();
  await page.screenshot({ path: join(shotDir, '07-inspector-zoom.png') });

  console.log('9. 导出快照下载');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-toolbar-action="export"]').click();
  const download = await downloadPromise;
  check('导出文件名正确', /migration-graph-.*\.json/.test(download.suggestedFilename()), download.suggestedFilename());

  console.log('10. 移动端视口');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('移动端无横向溢出', overflow <= 2, `overflow=${overflow}`);
  await page.screenshot({ path: join(shotDir, '08-mobile.png') });

  console.log('11. 控制台错误');
  check('浏览器无 console/page 错误', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' || '));
} catch (error) {
  failures.push(`E2E 异常: ${error.stack || error.message}`);
  await page.screenshot({ path: join(shotDir, '99-error.png'), fullPage: true }).catch(() => {});
} finally {
  await browser.close();
  server.close();
}

await writeFile(join(shotDir, 'result.json'), JSON.stringify({ failures, consoleErrors }, null, 2));
console.log(`\n截图与结果已写入 ${shotDir}`);
if (failures.length) {
  console.error(`\n${failures.length} 项验证失败:`);
  for (const failure of failures) console.error(' -', failure);
  process.exit(1);
}
console.log('全部 E2E 验证通过 ✅');
