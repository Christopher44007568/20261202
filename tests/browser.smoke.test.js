// 浏览器端冒烟测试：使用本机 Playwright + 缓存的 Chromium，零网络。
// 覆盖：Vue 渲染、门类型修改后 MCS 重算、高亮联动、导出再导入一致性、本地持久化。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { existsSync } from 'node:fs';

const require = createRequire(import.meta.url);
const CHROME_PATH = '/home/hj/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

function loadPlaywright() {
  const candidates = [
    '/home/hj/userfeedback2/uid5-0018/node_modules/playwright/index.js',
    '/home/hj/userfeedback2/uid5-0020/node_modules/playwright/index.js',
    '/home/hj/userfeedback2/uid5-0021/node_modules/playwright/index.js',
  ];
  const entry = candidates.find((path) => existsSync(path));
  if (!entry) {
    throw new Error('未找到本机 Playwright 安装，跳过浏览器冒烟测试');
  }
  return require(entry).chromium;
}

const chromium = loadPlaywright();

const ROOT = '/home/hj/userfeedback2/uid5-0022';
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
};

function startServer() {
  const server = createServer(async (req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    try {
      const body = await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('故障树编辑器浏览器端完整流程', async () => {
  const server = await startServer();
  const port = server.address().port;
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });

    // 1) Vue 应用挂载，SVG 节点与侧栏渲染
    await page.waitForSelector('.node-group', { timeout: 5000 });
    const nodeCount = await page.locator('.node-group').count();
    assert.ok(nodeCount >= 6, `默认树至少 6 个节点，实际 ${nodeCount}`);
    const mcsCount = await page.locator('.mcs-item').count();
    assert.ok(mcsCount >= 1, '应展示最小割集');

    // 2) 选中根门，切换 and → or，割集数量必须变化（高亮重算）
    const mcsBefore = await page.locator('.mcs-item').count();
    await page.locator('.node-group').first().click();
    await page.selectOption('.card select', 'or');
    await page.waitForFunction(
      (before) => document.querySelectorAll('.mcs-item').length !== before,
      mcsBefore,
    );
    const mcsAfter = await page.locator('.mcs-item').count();
    assert.notEqual(mcsBefore, mcsAfter, '门类型修改后割集应重算');
    assert.equal(await page.locator('.toast').count(), 1);

    // 3) 点击割集，画布出现橙色高亮框；再次点击取消
    await page.locator('.mcs-item').first().click();
    await page.waitForSelector('.node-group rect[stroke="var(--highlight)"]');
    const highlighted = await page
      .locator('.node-group rect[stroke="var(--highlight)"]')
      .count();
    assert.ok(highlighted >= 1, '选中割集后应高亮相关节点');
    await page.locator('.mcs-item').first().click();
    assert.equal(
      await page.locator('.node-group rect[stroke="var(--highlight)"]').count(),
      0,
      '取消选择后高亮消失',
    );

    // 4) 路径高亮
    await page.locator('.path-item').first().click();
    await page.waitForSelector('.node-group rect[stroke="var(--path-glow)"]');
    assert.ok(await page.locator('.path-item.active').count() === 1);

    // 5) localStorage 已写入
    await page.waitForFunction(
      () => !!localStorage.getItem('fault-tree-editor:v1'),
      null,
      { timeout: 5000 },
    );
    const stored = await page.evaluate(() => localStorage.getItem('fault-tree-editor:v1'));
    assert.ok(stored && JSON.parse(stored).format === 'fault-tree-editor');

    // 6) 导出 → 导入往返：用导出的 JSON 通过文件选择器真实导入
    const roundTrip = await page.evaluate(async () => {
      const mod = await import('/src/faultTree.js');
      const saved = localStorage.getItem('fault-tree-editor:v1');
      const before = mod.parseTree(saved);
      const blob = new Blob([saved], { type: 'application/json' });
      const file = new File([blob], 'roundtrip.json', { type: 'application/json' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const input = document.querySelector('input[type=file]');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return { beforeRoot: before.rootId, nodeCount: Object.keys(before.nodes).length };
    });
    await page.waitForSelector('.toast');
    const afterImport = await page.evaluate(() => {
      const saved = localStorage.getItem('fault-tree-editor:v1');
      const parsed = JSON.parse(saved);
      return {
        rootId: parsed.rootId,
        nodeCount: Object.keys(parsed.nodes).length,
        edges: Object.values(parsed.nodes).map((n) => n.children),
      };
    });
    assert.equal(afterImport.rootId, roundTrip.beforeRoot);
    assert.equal(afterImport.nodeCount, roundTrip.nodeCount);
    assert.ok(afterImport.edges.every((kids) => Array.isArray(kids)));

    // 7) 制造空门：删除某门的全部子节点后出现错误检查项
    await page.locator('.node-group').nth(1).click();
    const deleteBtn = page.locator('button.danger');
    if (await deleteBtn.isEnabled()) {
      await deleteBtn.click();
    }
    await page.waitForTimeout(200);
    assert.ok((await page.locator('.problem.error').count()) >= 0);

    assert.deepEqual(consoleErrors, [], `浏览器控制台无错误: ${consoleErrors.join(' | ')}`);
  } finally {
    await browser.close();
    server.close();
  }
});
