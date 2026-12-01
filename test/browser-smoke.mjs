/* Browser smoke + interaction test via Chrome DevTools Protocol (zero deps).
 * Requires the app server running on PORT (default 8123) and a Chromium binary.
 * Usage: node test/browser-smoke.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = process.env.PORT || '8123';
const URL = `http://127.0.0.1:${PORT}/`;
const CHROME = process.env.CHROME_BIN ||
  '/home/hj/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const SHOT_DIR = '/tmp/tdg-shots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  if (fs.existsSync(CHROME)) return CHROME;
  for (const p of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Chromium not found; set CHROME_BIN');
}

const chrome = spawn(findChrome(), [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=9333', '--remote-allow-origins=*',
  `--user-data-dir=${path.join(os.tmpdir(), 'tdg-cdp-' + Date.now())}`,
  '--window-size=1680,1000', 'about:blank'
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json/list');
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('DevTools endpoint not reachable');
}

const ws = new WebSocket(await getWsUrl());
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let msgId = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
function cdp(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) {
    throw new Error('Page exception: ' + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  }
  return r.result.result.value;
}
async function shot(name) {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.result.data, 'base64'));
  console.log('  screenshot ->', path.join(SHOT_DIR, name + '.png'));
}

const results = [];
const pageErrors = [];
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra });
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
}

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === 'Runtime.exceptionThrown') {
    pageErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'exception');
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    pageErrors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
  }
});

try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Page.navigate', { url: URL });
  for (let i = 0; i < 60; i++) {
    const ready = await evalJs('!!(window.TDG_APP && document.querySelector("token-graph")?.shadowRoot?.querySelector("g.node"))');
    if (ready) break;
    await sleep(250);
  }
  await sleep(1200); // let the force layout finish

  console.log('\n[1] Initial render');
  const initial = await evalJs(`(() => {
    const g = document.querySelector('token-graph').shadowRoot;
    return {
      nodes: g.querySelectorAll('g.node').length,
      edgeGroups: g.querySelectorAll('.edge-group').length,
      cycleNodes: g.querySelectorAll('g.node.is-cycle').length,
      missingNodes: g.querySelectorAll('g.node.is-missing').length,
      crossNodes: g.querySelectorAll('g.node.is-cross').length,
      badge: document.getElementById('issueBadge').textContent,
      counts: TDG.store.getAnalysis().counts,
      view: g.querySelector('#viewport').getAttribute('transform')
    };
  })()`);
  console.log('  initial state:', JSON.stringify(initial));
  check('86 SVG nodes (83 tokens + 3 ghosts)', initial.nodes === 86, initial.nodes);
  check('cycle nodes highlighted (3)', initial.cycleNodes === 3, initial.cycleNodes);
  check('missing ghost nodes (3)', initial.missingNodes === 3, initial.missingNodes);
  check('cross-theme conflict markers (3 conflicted tokens)', initial.crossNodes === 3, initial.crossNodes);
  check('issue badge shows 22', initial.badge === '22', initial.badge);
  await shot('01-light-overview');

  console.log('\n[2] Ghost node click jumps to fix queue');
  const ghostClick = await evalJs(`(() => {
    const g = document.querySelector('token-graph').shadowRoot;
    const ghost = g.querySelector('g.node.is-missing');
    if (!ghost) return { found: false };
    ghost.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    const panel = document.querySelector('issue-panel').shadowRoot;
    return {
      found: true,
      tab: TDG.store.state.rightTab,
      key: TDG.store.state.highlightKey,
      flash: !!panel.querySelector('.card-item.flash')
    };
  })()`);
  check('ghost click switches to issues tab', ghostClick.found && ghostClick.tab === 'issues', ghostClick);
  check('ghost click highlights matching fix item', !!ghostClick.key && ghostClick.flash, ghostClick);
  await shot('02-ghost-fix-jump');

  console.log('\n[3] Select token + detail');
  await evalJs(`document.querySelector('.panel-tab[data-tab="detail"]').click()`);
  await evalJs(`TDG.store.select('semantic.color.primary')`);
  await sleep(300);
  const detailLight = await evalJs(`(() => {
    const d = document.querySelector('token-detail').shadowRoot;
    return {
      heroValue: d.querySelector('.hero-value')?.textContent,
      hasChain: d.querySelectorAll('.chain-step').length,
      usageItems: d.querySelectorAll('.usage-item').length,
      renameBtn: !!d.querySelector('[data-action="rename"]')
    };
  })()`);
  check('detail resolves primary light #2563eb', detailLight.heroValue === '#2563eb', detailLight);
  check('detail shows chain steps', detailLight.hasChain >= 2, detailLight.hasChain);
  check('detail shows usage record', detailLight.usageItems >= 1, detailLight.usageItems);
  await shot('02-detail-light');

  console.log('\n[3b] Search filtering + focus retention');
  const searchTest = await evalJs(`(() => {
    const list = document.querySelector('token-list');
    const input = list.shadowRoot.querySelector('#search');
    input.focus();
    input.value = 'blue.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const fresh = list.shadowRoot.querySelector('#search');
    const rows = list.shadowRoot.querySelectorAll('.token-row');
    const result = { focused: list.shadowRoot.activeElement === fresh, rowCount: rows.length, firstId: rows[0] && rows[0].dataset.id, query: TDG.store.state.query };
    fresh.value = '';
    fresh.dispatchEvent(new Event('input', { bubbles: true }));
    return result;
  })()`);
  check('search filters to blue.5* tokens', searchTest.rowCount === 1 && searchTest.firstId === 'color.blue.500', searchTest);
  check('search input keeps focus after re-render', searchTest.focused === true, searchTest);

  console.log('\n[3] Theme switch: dark updates values, not structure');
  const sigBefore = await evalJs(`(() => {
    const g = document.querySelector('token-graph').shadowRoot;
    return { nodes: g.querySelectorAll('g.node').length, edges: g.querySelectorAll('.edge-group').length, view: g.querySelector('#viewport').getAttribute('transform') };
  })()`);
  await evalJs(`document.querySelector('theme-switcher').shadowRoot.querySelector('[data-theme="dark"]').click()`);
  await sleep(400);
  const dark = await evalJs(`(() => {
    const d = document.querySelector('token-detail').shadowRoot;
    const g = document.querySelector('token-graph').shadowRoot;
    return {
      theme: TDG.store.state.themeId,
      heroValue: d.querySelector('.hero-value')?.textContent,
      nodes: g.querySelectorAll('g.node').length,
      edges: g.querySelectorAll('.edge-group').length,
      view: g.querySelector('#viewport').getAttribute('transform'),
      activeConflictNodes: g.querySelectorAll('g.node.is-conflict').length
    };
  })()`);
  check('theme switched to dark', dark.theme === 'dark');
  check('primary resolved dark #60a5fa', dark.heroValue === '#60a5fa', dark.heroValue);
  check('graph node count unchanged', dark.nodes === sigBefore.nodes);
  check('graph edge count unchanged', dark.edges === sigBefore.edges);
  check('viewport transform unchanged (no relayout)', dark.view === sigBefore.view, { before: sigBefore.view, after: dark.view });
  check('dark active conflict marker on stack-gap (1)', dark.activeConflictNodes === 1, dark.activeConflictNodes);
  await shot('03-dark-detail');

  console.log('\n[4] Theme switch: contrast + issues tab');
  await evalJs(`document.querySelector('theme-switcher').shadowRoot.querySelector('[data-theme="contrast"]').click()`);
  await sleep(400);
  const contrast = await evalJs(`(() => {
    const d = document.querySelector('token-detail').shadowRoot;
    const g = document.querySelector('token-graph').shadowRoot;
    document.querySelector('.panel-tab[data-tab="issues"]').click();
    return {
      theme: TDG.store.state.themeId,
      heroValue: d.querySelector('.hero-value')?.textContent,
      activeConflictNodes: g.querySelectorAll('g.node.is-conflict').length,
      issueSelects: document.querySelector('issue-panel').shadowRoot.querySelectorAll('select[data-fix-for]').length,
      conflictCards: document.querySelector('issue-panel').shadowRoot.querySelectorAll('#sec-conflicts .card-item').length,
      cycleCards: document.querySelector('issue-panel').shadowRoot.querySelectorAll('#sec-cycles .card-item').length,
      unusedRows: document.querySelector('issue-panel').shadowRoot.querySelectorAll('#sec-unused .row-item').length
    };
  })()`);
  check('contrast primary literal #ffd400', contrast.heroValue === '#ffd400', contrast.heroValue);
  check('contrast active conflict markers (card + focus = 2)', contrast.activeConflictNodes === 2, contrast.activeConflictNodes);
  check('fix queue has 3 broken refs', contrast.issueSelects === 3, contrast.issueSelects);
  check('conflict section has 3 cards', contrast.conflictCards === 3, contrast.conflictCards);
  check('cycle section has 1 card', contrast.cycleCards === 1);
  check('unused list non-empty', contrast.unusedRows > 5, contrast.unusedRows);
  await sleep(300);
  await shot('04-contrast-issues');
  await evalJs(`document.querySelector('issue-panel').shadowRoot.querySelector('#sec-conflicts').scrollIntoView()`);
  await sleep(400);
  await shot('04b-conflicts');
  await evalJs(`document.querySelector('issue-panel').shadowRoot.querySelector('#sec-broken').scrollIntoView()`);
  await sleep(400);
  await shot('04c-broken-queue');

  console.log('\n[5] Rename flow via dialog');
  await evalJs(`document.querySelector('.panel-tab[data-tab="detail"]').click(); TDG.store.select('color.blue.500');`);
  await sleep(200);
  await evalJs(`document.dispatchEvent(new CustomEvent('tdg:rename', { detail: { id: 'color.blue.500' } }))`);
  await sleep(200);
  const dialogOpen = await evalJs(`document.querySelector('rename-dialog').hasAttribute('open')`);
  check('rename dialog opens', dialogOpen === true);
  await shot('05-rename-dialog');
  const renameResult = await evalJs(`(() => {
    const dlg = document.querySelector('rename-dialog').shadowRoot;
    dlg.querySelector('#newId').value = 'color.blue.azure';
    dlg.querySelector('#confirm').click();
    return {
      open: document.querySelector('rename-dialog').hasAttribute('open'),
      hasNew: TDG.store.state.data.tokens.some(t => t.id === 'color.blue.azure'),
      hasOld: TDG.store.state.data.tokens.some(t => t.id === 'color.blue.500'),
      edgesToNew: TDG.analysis.buildGraph(TDG.store.state.data).edges.filter(e => e.to === 'color.blue.azure').length,
      edgesToOld: TDG.analysis.buildGraph(TDG.store.state.data).edges.filter(e => e.to === 'color.blue.500').length,
      hoverResolved: TDG.store.getResolutions('light').get('semantic.color.primary-hover').final
    };
  })()`);
  check('dialog closes after confirm', renameResult.open === false);
  check('new token id exists', renameResult.hasNew);
  check('old id gone', !renameResult.hasOld);
  check('references synced to new id (2 edges)', renameResult.edgesToNew === 2, renameResult.edgesToNew);
  check('no edges to old id', renameResult.edgesToOld === 0);
  check('renamed chain resolves', renameResult.hoverResolved === '#3b82f6', renameResult.hoverResolved);
  await shot('06-after-rename');

  console.log('\n[6] Fix queue actions');
  const fixResult = await evalJs(`(async () => {
    document.querySelector('.panel-tab[data-tab="issues"]').click();
    const panel = document.querySelector('issue-panel').shadowRoot;
    function fixOne(targetMatch, targetId) {
      const cards = [...panel.querySelectorAll('.card-item[data-key]')].filter(c => c.querySelector('select[data-fix-for]'));
      const card = cards.find(c => c.textContent.includes(targetMatch));
      if (!card) return 'card-not-found:' + targetMatch;
      const sel = card.querySelector('select[data-fix-for]');
      if (targetId) { sel.value = targetId; }
      card.querySelector('[data-action="relink"]').click();
      return 'ok';
    }
    const a = fixOne('color.ghost.400', 'color.gray.400');
    await new Promise(r => setTimeout(r, 100));
    const b = fixOne('font.family.display', 'font.family.sans');
    await new Promise(r => setTimeout(r, 100));
    const c = fixOne('color.focus.ring');
    await new Promise(r => setTimeout(r, 300));
    const an = TDG.store.getAnalysis();
    return { a, b, c, broken: an.brokenRefs.length, conflicts: an.conflicts.length,
      ghostResolved: TDG.store.getResolutions('light').get('semantic.color.ghost').final,
      h1ok: TDG.store.getResolutions('light').get('font.heading.h1').ok,
      focusOk: TDG.store.getResolutions('contrast').get('semantic.color.focus-ring').ok,
      badge: document.getElementById('issueBadge').textContent };
  })()`);
  console.log('  fix result:', JSON.stringify(fixResult));
  check('ghost relink applied', fixResult.a === 'ok', fixResult.a);
  check('h1 relink applied', fixResult.b === 'ok', fixResult.b);
  check('focus relink applied', fixResult.c === 'ok', fixResult.c);
  check('all broken refs cleared', fixResult.broken === 0, fixResult.broken);
  check('ghost resolves to gray.400', fixResult.ghostResolved === '#9ca3af', fixResult.ghostResolved);
  check('h1 composite resolves', fixResult.h1ok === true);
  check('focus override relinked and resolves', fixResult.focusOk === true, fixResult);
  check('two type conflicts remain', fixResult.conflicts === 2, fixResult.conflicts);
  await shot('07-after-fixes');

  console.log('\n[7] CSS export dialog');
  await evalJs(`document.dispatchEvent(new CustomEvent('tdg:export'))`);
  await sleep(300);
  const exportInfo = await evalJs(`(() => {
    const d = document.querySelector('export-dialog').shadowRoot;
    const code = d.querySelector('#code').textContent;
    return { open: document.querySelector('export-dialog').hasAttribute('open'),
      hasPrimaryContrast: code.includes('--semantic-color-primary: #ffd400;'),
      hasRenamedVar: code.includes('--color-blue-azure: #3b82f6;'),
      lines: code.split('\\n').length };
  })()`);
  check('export dialog opens', exportInfo.open === true);
  check('export contains contrast resolved value', exportInfo.hasPrimaryContrast);
  check('export contains renamed token var', exportInfo.hasRenamedVar);
  await shot('08-export-dialog');

  await evalJs(`document.querySelector('export-dialog').shadowRoot.querySelector('[data-close]').click()`);
  await sleep(200);

  console.log('\n[9] Runtime error scan');
  check('no uncaught page errors', pageErrors.length === 0, pageErrors.slice(0, 5));

  const failed = results.filter((r) => !r.ok);
  console.log('\n========================================');
  console.log('SMOKE PASSED: ' + (results.length - failed.length) + '  FAILED: ' + failed.length);
  if (failed.length) { console.log(failed.map((f) => 'FAIL: ' + f.name).join('\n')); process.exitCode = 1; }
} catch (err) {
  console.error('SMOKE ERROR:', err);
  process.exitCode = 1;
} finally {
  ws.close();
  chrome.kill();
  setTimeout(() => process.exit(process.exitCode || 0), 300);
}
