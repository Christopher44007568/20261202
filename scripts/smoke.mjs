import puppeteer from 'puppeteer-core';
import { existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/home/hj/.cache/puppeteer/chrome/linux-157.0.8103.50/chrome-linux64/chrome',
  '/home/hj/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const CHROME_BIN = CHROME_CANDIDATES.find((path) => existsSync(path)) ?? CHROME_CANDIDATES[0];

const URL = process.env.SMOKE_URL || 'http://127.0.0.1:4180/';
const results = [];
const pageErrors = [];

function check(name, condition, extra = '') {
  results.push({ name, ok: Boolean(condition), extra: String(extra) });
  console.log(`${condition ? 'PASS' : 'FAIL'} - ${name}${extra ? ` :: ${extra}` : ''}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME_BIN,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
page.on('pageerror', (error) => pageErrors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') pageErrors.push(`console.error: ${message.text()}`);
});

try {
  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.waitForSelector('[data-testid="zone-tab-a"]', { timeout: 10000 });
  await sleep(300);

  check('应用标题渲染', (await page.$eval('h1', (el) => el.textContent))?.includes('活动场地检查表'));
  check('两个区域标签页存在', await page.$('[data-testid="zone-tab-a"]') && await page.$('[data-testid="zone-tab-b"]'));
  const facilityCount = await page.$$eval('[data-testid^="facility-fac-"]', (els) => els.length);
  check('四个设施分组渲染', facilityCount === 4, `facilities=${facilityCount}`);
  const initialCards = await page.$$eval('[data-testid^="item-card-"]', (els) => els.length);
  check('初始仅渲染 11 个无根依赖的检查项（7 个依赖项隐藏）', initialCards === 11, `cards=${initialCards}`);

  // ---- 切换区域：草稿与焦点保持 ----
  await page.click('[data-testid="inspector-input-zone-a"]');
  await page.type('[data-testid="inspector-input-zone-a"]', '阿检查人');
  await sleep(100);
  await page.click('[data-testid="zone-tab-b"]');
  await page.waitForSelector('[data-testid="zone-panel-zone-b"]:not(.panel-hidden)', { timeout: 5000 });
  await page.click('[data-testid="inspector-input-zone-b"]');
  await page.type('[data-testid="inspector-input-zone-b"]', '贝检查人');
  await sleep(100);
  await page.click('[data-testid="zone-tab-a"]');
  await page.waitForSelector('[data-testid="zone-panel-zone-a"]:not(.panel-hidden)', { timeout: 5000 });
  await sleep(300);
  const aInspector = await page.$eval('[data-testid="inspector-input-zone-a"]', (el) => el.value);
  const bInspector = await page.$eval('[data-testid="inspector-input-zone-b"]', (el) => el.value);
  const activeFocusKey = await page.evaluate(() => document.activeElement?.dataset?.focusKey ?? null);
  check('切回 A 区后负责人草稿保留', aInspector === '阿检查人', `value=${aInspector}`);
  check('B 区草稿在隐藏面板中保留', bInspector === '贝检查人', `value=${bInspector}`);
  check('切回 A 区后焦点恢复到原字段', activeFocusKey === 'zone-a|inspector', `focus=${activeFocusKey}`);

  // ---- 依赖动态展开 ----
  await page.click('[data-testid="verdict-abnormal-a-stage-floor"]');
  await page.waitForSelector('[data-testid="item-card-a-stage-floor-check"]', { timeout: 5000 });
  const childStatus = await page.$eval('[data-testid="status-a-stage-floor-check"]', (el) => el.textContent);
  check('父项异常后依赖补充项动态展开且为未检查', childStatus?.includes('未检查'), `status=${childStatus}`);

  await page.click('[data-testid="item-card-a-stage-floor"] [data-testid="photo-library-PH-LIB-01"]');
  await sleep(150);
  const floorPhotoReq = await page.$eval('[data-testid="photo-requirement-a-stage-floor"]', (el) => el.textContent);
  check('父项添加照片引用后计数更新', floorPhotoReq?.includes('已引用 1 张'), floorPhotoReq ?? '');
  await page.click('[data-testid="item-card-a-stage-floor"] [data-testid="reviewer-chip-王建国"]');
  await sleep(100);
  const floorReviewer = await page.$eval('[data-testid="reviewer-input-a-stage-floor"]', (el) => el.value);
  check('父项复查人可选择', floorReviewer === '王建国', `reviewer=${floorReviewer}`);

  // 真实图片上传：FileReader + canvas 压缩 -> JPEG dataURL + 引用号
  const pngPath = join(tmpdir(), 'venue-evidence.png');
  writeFileSync(
    pngPath,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    ),
  );
  await page.click('[data-testid="verdict-abnormal-a-stage-edge"]');
  await sleep(200);
  const edgeInput = await page.$('[data-testid="photo-input-a-stage-edge"]');
  await edgeInput.uploadFile(pngPath);
  await page.waitForFunction(
    () => document.querySelector('[data-testid="photo-requirement-a-stage-edge"]')?.textContent.includes('已引用 1 张'),
    { timeout: 8000 },
  );
  const edgeImgSrc = await page.$eval('[data-testid="item-card-a-stage-edge"] .photo-thumb img', (img) => img.src);
  check('上传图片经压缩并生成照片引用', edgeImgSrc.startsWith('data:image/jpeg'), edgeImgSrc.slice(0, 28));

  await page.click('[data-testid="verdict-abnormal-a-seat"]');
  await sleep(200);
  await page.click('[data-testid="item-card-a-seat"] [data-testid="photo-library-PH-LIB-02"]');
  await sleep(150);
  await page.click('[data-testid="item-card-a-seat"] [data-testid="reviewer-chip-李婉婷"]');
  await sleep(100);

  // 父项异常条件变化为正常：仅依赖项重开，无关项保留
  await page.click('[data-testid="verdict-normal-a-stage-floor"]');
  await page.waitForFunction(
    () => document.querySelector('[data-testid="item-card-a-stage-floor-check"]') === null,
    { timeout: 5000 },
  );
  await sleep(200);
  const seatStatus = await page.$eval('[data-testid="status-a-seat"]', (el) => el.textContent);
  const seatReviewer = await page.$eval('[data-testid="reviewer-input-a-seat"]', (el) => el.value);
  check('父项改正常后依赖项收起移除', true);
  check('无关项 a-seat 异常状态保留', seatStatus?.includes('异常'), `status=${seatStatus}`);
  check('无关项 a-seat 复查人草稿保留', seatReviewer === '李婉婷', `reviewer=${seatReviewer}`);

  await page.click('[data-testid="verdict-abnormal-a-stage-floor"]');
  await page.waitForSelector('[data-testid="item-card-a-stage-floor-check"]', { timeout: 5000 });
  await sleep(200);
  const childResetStatus = await page.$eval('[data-testid="status-a-stage-floor-check"]', (el) => el.textContent);
  const floorPhotoReq2 = await page.$eval('[data-testid="photo-requirement-a-stage-floor"]', (el) => el.textContent);
  const floorReviewer2 = await page.$eval('[data-testid="reviewer-input-a-stage-floor"]', (el) => el.value);
  check('父项再次异常时依赖项以未检查重开', childResetStatus?.includes('未检查'), `status=${childResetStatus}`);
  check('父项自身照片草稿不被联动清除', floorPhotoReq2?.includes('已引用 1 张'), floorPhotoReq2 ?? '');
  check('父项自身复查人草稿不被联动清除', floorReviewer2 === '王建国', `reviewer=${floorReviewer2}`);

  await page.screenshot({ path: '/tmp/smoke-zone-a.png', fullPage: false });

  // ---- 提交拦截：B 区 b-fire 缺照片与复查人 ----
  await page.click('[data-testid="zone-tab-b"]');
  await page.waitForSelector('[data-testid="zone-panel-zone-b"]:not(.panel-hidden)', { timeout: 5000 });
  await sleep(200);
  await page.click('[data-testid="verdict-abnormal-b-fire"]');
  await page.waitForSelector('[data-testid="photo-requirement-b-fire"]', { timeout: 5000 });
  await sleep(150);
  const fireReq0 = await page.$eval('[data-testid="photo-requirement-b-fire"]', (el) => el.textContent);
  check('b-fire 初始缺 2 张必需照片', fireReq0?.includes('已引用 0 张'), fireReq0 ?? '');

  await page.click('[data-testid="submit-btn"]');
  await page.waitForSelector('[data-testid="issues-drawer"]', { timeout: 5000 });
  await sleep(200);
  const drawerText1 = await page.$eval('[data-testid="issues-drawer"]', (el) => el.textContent ?? '');
  check('缺必需照片阻止提交并列出原因', drawerText1.includes('消防器材、消火栓与通道') && drawerText1.includes('缺少必需照片'));
  check('缺复查人阻止提交并列出原因', drawerText1.includes('必须指定复查人'));

  await page.click('[data-testid="issue-locate-a-stage-floor-check"]');
  await sleep(500);
  const locateFocus = await page.evaluate(() => document.activeElement?.dataset?.focusKey ?? null);
  const locateHighlight = await page.$eval('[data-testid="item-card-a-stage-floor-check"]', (el) => el.classList.contains('is-highlighted'));
  const drawerClosedAfterLocate = (await page.$('[data-testid="issues-drawer"]')) === null;
  check('问题定位：切回 A 区、高亮卡片、聚焦目标字段并收起抽屉',
    locateFocus === 'zone-a|a-stage-floor-check|verdict' && locateHighlight && drawerClosedAfterLocate,
    `focus=${locateFocus} highlighted=${locateHighlight} drawerClosed=${drawerClosedAfterLocate}`);

  await page.click('[data-testid="zone-tab-b"]');
  await sleep(400);
  await page.click('[data-testid="item-card-b-fire"] [data-testid="photo-library-PH-LIB-01"]');
  await sleep(120);
  await page.click('[data-testid="item-card-b-fire"] [data-testid="photo-library-PH-LIB-01"]');
  await sleep(120);
  await page.click('[data-testid="item-card-b-fire"] [data-testid="reviewer-chip-张海涛"]');
  await sleep(300);
  const fireReq2 = await page.$eval('[data-testid="photo-requirement-b-fire"]', (el) => el.textContent);
  const fireReviewer = await page.$eval('[data-testid="reviewer-input-b-fire"]', (el) => el.value);
  const fireInlineErrors = await page.$('[data-testid="card-errors-b-fire"]');
  check('补齐 2 张照片与复查人后该项内联错误消失', fireReq2?.includes('已引用 2 张') && fireReviewer === '张海涛' && fireInlineErrors === null,
    `req=${fireReq2} reviewer=${fireReviewer} inlineErrors=${Boolean(fireInlineErrors)}`);

  // ---- 注入完整合法状态，验证成功提交与汇总口径 ----
  const catalog = await page.evaluate(() => window.__checklist.CHECKLIST_ITEMS);
  const validResponse = (item) => ({
    verdict: 'abnormal',
    anomalyType: item.anomalyOptions?.[0] ?? '其他',
    anomalyNote: '冒烟测试',
    answers: Object.fromEntries((item.followUps ?? []).filter((q) => q.required).map((q) => [q.id, q.options?.[0]?.value ?? 'ok'])),
    photos: Array.from({ length: item.requiredPhotos ?? 1 }, (_, i) => ({
      id: `smoke-photo-${item.id}-${i}`, ref: `SMK-${item.code}-${i + 1}`, name: `smoke-${i + 1}.jpg`,
      source: 'upload', addedAt: 1,
    })),
    reviewer: '冒烟复查人', rectStatus: 'closed', rectNote: '已闭环', updatedAt: 1,
  });
  const fullMap = {};
  for (const item of catalog) {
    if (item.dependsOn?.length) {
      const parent = catalog.find((c) => c.id === item.dependsOn[0].parentId);
      fullMap[`${parent.zoneId}::${parent.id}`] = validResponse(parent);
    }
    fullMap[`${item.zoneId}::${item.id}`] = validResponse(item);
  }
  await page.evaluate((map) => { window.__checklist.store.responses = map; }, fullMap);
  await sleep(300);
  await page.click('[data-testid="submit-btn"]');
  await page.waitForSelector('[data-testid="submit-modal"]', { timeout: 6000 });
  const modalText = await page.$eval('[data-testid="submit-modal"]', (el) => el.textContent ?? '');
  check('全部满足后最终提交成功弹窗出现', modalText.includes('检查表提交成功'), modalText.slice(0, 80));

  await page.click('[data-testid="modal-view-summary"]');
  await page.waitForSelector('[data-testid="summary-view"]', { timeout: 5000 });
  await sleep(300);
  const integrityComplete = await page.$eval('[data-testid="integrity-badge"]', (el) => el.dataset.complete);
  const integrityText = await page.$eval('[data-testid="integrity-badge"]', (el) => el.textContent ?? '');
  const summaryRows = await page.$$eval('[data-testid^="summary-row-"]', (els) => els.length);
  check('汇总完整性校验通过（无重复无遗漏）', integrityComplete === 'true' && integrityText.includes('重复键 0') && integrityText.includes('遗漏 0'), integrityText.replace(/\s+/g, ' ').slice(0, 120));
  check('汇总表恰好 18 行检查项', summaryRows === 18, `rows=${summaryRows}`);
  check('两个区域汇总分区都存在', await page.$('[data-testid="summary-zone-zone-a"]') && await page.$('[data-testid="summary-zone-zone-b"]'));
  check('提交成功横幅显示', Boolean(await page.$('[data-testid="submitted-banner"]')));
  await page.screenshot({ path: '/tmp/smoke-summary.png', fullPage: true });

  // ---- 刷新后草稿/汇总仍在（localStorage 分片持久化） ----
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await sleep(500);
  const modalAfterReload = await page.$('[data-testid="submit-modal"]');
  if (modalAfterReload) await page.click('[data-testid="modal-close"]');
  await page.click('[data-testid="summary-btn"]');
  await page.waitForSelector('[data-testid="summary-view"]', { timeout: 5000 });
  const rowsAfterReload = await page.$$eval('[data-testid^="summary-row-"]', (els) => els.length);
  const integrityAfterReload = await page.$eval('[data-testid="integrity-badge"]', (el) => el.dataset.complete);
  check('刷新后汇总仍为 18 行且口径完整', rowsAfterReload === 18 && integrityAfterReload === 'true', `rows=${rowsAfterReload}`);
  await page.click('[data-testid="zone-tab-a"]');
  await sleep(300);
  const inspectorAfterReload = await page.$eval('[data-testid="inspector-input-zone-a"]', (el) => el.value);
  check('刷新后区域负责人草稿从本地恢复', inspectorAfterReload === '阿检查人', `value=${inspectorAfterReload}`);
} catch (error) {
  check('冒烟脚本未抛异常', false, error?.stack?.split('\n').slice(0, 3).join(' | ') ?? String(error));
  await page.screenshot({ path: '/tmp/smoke-error.png', fullPage: true }).catch(() => {});
} finally {
  await sleep(200);
  check('浏览器运行期间无页面错误', pageErrors.length === 0, pageErrors.slice(0, 5).join(' || '));
  writeFileSync('/tmp/smoke-result.json', JSON.stringify({ results, pageErrors }, null, 2));
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length === 0 && pageErrors.length === 0 ? 0 : 1);
