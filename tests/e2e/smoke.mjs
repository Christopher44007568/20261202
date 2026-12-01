import puppeteer from 'puppeteer'

const chromePath = '/home/hj/.cache/puppeteer/chrome/linux-157.0.8103.50/chrome-linux64/chrome'
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
})
const page = await browser.newPage()
await page.setViewport({ width: 1600, height: 1000 })
const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
})

await page.goto('http://127.0.0.1:5199/', { waitUntil: 'networkidle0' })
await page.waitForSelector('svg.graph')

const counts = await page.evaluate(() => ({
  nodes: document.querySelectorAll('.node-rect').length,
  edges: document.querySelectorAll('.edge-path').length,
  issues: document.querySelectorAll('.issue-list li').length,
  issueText: [...document.querySelectorAll('.issue-list .kind')].map((el) => el.textContent)
}))
console.log('initial counts:', JSON.stringify(counts))

async function currentFocus() {
  return page.evaluate(() => document.querySelector('.topbar b')?.textContent)
}

await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
console.log('focus after 2 Tab:', await currentFocus())

await page.evaluate(() => {
  const cards = [...document.querySelectorAll('.graph-card')]
  cards.find((el) => el.textContent.includes('嵌套弹窗')).click()
})
await new Promise((r) => setTimeout(r, 200))
console.log('nested issues:', await page.evaluate(() =>
  [...document.querySelectorAll('.issue-list .kind')].map((el) => el.textContent)))

await page.keyboard.press('Tab')
await page.keyboard.press('Enter')
console.log('after Enter modal, focus:', await currentFocus())
const openCount = await page.evaluate(() => document.querySelector('.topbar').textContent.match(/已开弹层：(\d+)/)?.[1])
console.log('open layers:', openCount)
const dimmed = await page.evaluate(() => document.querySelectorAll('.node-rect.dimmed').length)
console.log('dimmed base nodes:', dimmed)

const backBefore = await page.evaluate(() => ({
  flaggedEnter: document.querySelector('.edge-path.enter.flagged') !== null
}))
console.log('enter flagged before delete:', backBefore.flaggedEnter)

await page.evaluate(() => {
  const paths = [...document.querySelectorAll('.edge-path.back')]
  paths[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))
})
await new Promise((r) => setTimeout(r, 100))
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === '删除这条边').click())
await new Promise((r) => setTimeout(r, 150))
const afterDelete = await page.evaluate(() => ({
  flaggedEnter: document.querySelector('.edge-path.enter.flagged') !== null,
  missingIssues: [...document.querySelectorAll('.issue-list .kind')].map((el) => el.textContent)
}))
console.log('after delete back edge:', JSON.stringify(afterDelete))

await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
await page.keyboard.press('Enter')
await page.keyboard.press('Escape')
const steps = await page.evaluate(() => document.querySelectorAll('.step-list li').length)
console.log('recorded steps:', steps)
await page.evaluate(() => [...document.querySelectorAll('.replay-controls button')].find((b) => b.textContent === '播放').click())
await new Promise((r) => setTimeout(r, 1600))
const replayPos = await page.evaluate(() => document.querySelector('.replay-position')?.textContent)
console.log('replay status:', replayPos)

await page.evaluate(() => {
  const cards = [...document.querySelectorAll('.graph-card')]
  cards.find((el) => el.textContent.includes('侧边抽屉')).click()
})
await new Promise((r) => setTimeout(r, 200))
const drawerIssues = await page.evaluate(() =>
  [...document.querySelectorAll('.issue-list .kind')].map((el) => el.textContent))
console.log('drawer issues:', JSON.stringify(drawerIssues))

await page.evaluate(() => {
  const input = document.querySelector('.panel input[placeholder]')
  input.value = '冒烟快照'
  input.dispatchEvent(new Event('input'))
  ;[...document.querySelectorAll('button')].find((b) => b.textContent.includes('保存当前布局')).click()
})
await new Promise((r) => setTimeout(r, 150))
const snapshotCount = await page.evaluate(() => document.querySelectorAll('.snapshot-row').length)
console.log('snapshots stored:', snapshotCount)

console.log('RUNTIME ERRORS:', errors.length ? errors : 'none')
await browser.close()
if (errors.length) process.exit(1)
