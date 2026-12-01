import { chromium } from 'playwright';

const base = 'http://localhost:5199';
const shots = 'artifacts';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1680, height: 980 } });
const failures = [];
const externalRequests = [];

page.on('console', (message) => {
  if (message.type() === 'error') failures.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));
page.on('request', (request) => {
  const url = request.url();
  if (!url.includes('localhost:5199') && !url.startsWith('data:')) externalRequests.push(url);
});

const assert = (condition, label) => {
  if (!condition) failures.push(label);
  console.log(`${condition ? 'PASS' : 'FAIL'} - ${label}`);
};

await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.card');
await page.screenshot({ path: `${shots}/smoke-initial.png`, fullPage: false });

assert((await page.locator('.result-card strong').innerText()) === '数字专享礼包', '初始样例路径命中数字专享礼包');
assert((await page.locator('.edge.active-edge').count()) >= 2, 'SVG 中样例路径边被高亮');
assert((await page.locator('.badge-green').count()) >= 1, '初始样例配置检查通过');

await page.locator('.field-card').nth(0).click();
await page.locator('.field-card').nth(0).locator('.del').click();
await page.waitForTimeout(300);
assert(
  (await page.locator('.toast.error').filter({ hasText: '仍被' }).count()) === 1,
  '删除被引用字段被阻止并提示原因'
);

await page.locator('.field-card').nth(3).locator('.del').click();
await page.waitForTimeout(200);
assert((await page.locator('.field-card').count()) === 3, '未引用字段可以删除');

await page.locator('.card.condition').nth(0).click();
await page.waitForTimeout(200);
await page.locator('.add').filter({ hasText: '分支' }).click();
await page.waitForTimeout(200);
const branchCards = page.locator('.branch-card');
assert((await branchCards.count()) === 3, '新分支追加后共有 3 个分支');

const lastCard = branchCards.nth(2);
await lastCard.locator('select[multiple]').selectOption(['金卡']);
await lastCard.locator('select').nth(1).selectOption({ label: '结果 · 银卡成长礼' });
await page.waitForTimeout(300);
assert(
  (await page.locator('.issue').filter({ hasText: '重复命中' }).count()) >= 1,
  '重复取值触发重复优先级诊断'
);

await lastCard.locator('.icon-btn').filter({ hasText: '⌃' }).click();
await page.waitForTimeout(150);
await page.locator('.branch-card').nth(1).locator('.icon-btn').filter({ hasText: '⌃' }).click();
await page.waitForTimeout(300);
assert(
  (await page.locator('.toast').filter({ hasText: '样例路径已重新计算' }).count()) >= 1,
  '分支上移后提示路径已重新计算'
);
const movedResult = await page.locator('.result-card strong').innerText();
assert(
  movedResult === '银卡成长礼',
  `分支顺序改变后样例路径即时切换到新的高优先级结果（实际：${movedResult}）`
);
assert(
  (await page.locator('.issue').filter({ hasText: '不可达' }).count()) >= 1,
  '被完全遮蔽的分支报告不可达'
);

await page.locator('.tab').filter({ hasText: '未覆盖' }).click();
await page.waitForTimeout(150);
assert((await page.locator('.issue').count()) >= 1, '未覆盖页签列出取值覆盖问题');
await page.locator('.tab').filter({ hasText: '全部' }).click();

const beforeSwitch = await page.locator('.result-card strong').innerText();
await page.locator('.mini').filter({ hasText: '切换样例' }).click();
await page.waitForTimeout(300);
const secondTrace = await page.locator('.result-card strong').innerText();
const selectedField = await page.locator('.form select').first().inputValue();
const stepText = await page.locator('.step-body p').first().innerText();
assert(selectedField === '银卡', '切换样例后模拟器下拉值即时更新');
assert(stepText.includes('银卡'), '路径追踪步骤随样例输入即时重算');
assert(secondTrace === '银卡成长礼', `样例切换后到达正确结果（实际：${secondTrace}）`);

const localStorageJson = await page.evaluate(() => localStorage.getItem('decision-path-studio:v1'));
assert(Boolean(localStorageJson) && localStorageJson.includes('nodes'), '模型保存在浏览器 localStorage');
assert(externalRequests.length === 0, `无外部网络请求（发现：${externalRequests.join(', ') || '无'}）`);

await page.screenshot({ path: `${shots}/smoke-final.png`, fullPage: false });
assert(failures.length === 0, `无运行时错误（累计：${failures.join(' | ') || '无'}）`);

await browser.close();

if (failures.length) {
  console.error('\nFAILURES:\n' + failures.map((item) => `- ${item}`).join('\n'));
  process.exit(1);
}
console.log('\n全部冒烟检查通过。');
