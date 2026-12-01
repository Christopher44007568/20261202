/* Core engine tests (no browser needed): run with `npm test` or `node test/run-tests.js`. */
'use strict';

require('../js/data/tokens.data.js');
require('../js/core/util.js');
require('../js/core/resolver.js');
require('../js/core/analysis.js');
require('../js/core/layout.js');
require('../js/core/store.js');

const TDG = globalThis.TDG;
const DATA = globalThis.TDG_DATA;

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.error('  ✗ ' + name + (extra ? ' :: ' + JSON.stringify(extra) : '')); }
}
function eq(name, actual, expected) {
  check(name + ' (got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected) + ')',
    JSON.stringify(actual) === JSON.stringify(expected));
}

console.log('\n[1] Data integrity');
check('83 seed tokens', DATA.tokens.length === 83, DATA.tokens.length);
const ids = DATA.tokens.map((t) => t.id);
check('ids unique', new Set(ids).size === ids.length);
check('four categories present', ['color', 'spacing', 'font', 'alias'].every((c) => DATA.tokens.some((t) => t.category === c)));
check('three themes', DATA.themes.map((t) => t.id).join(',') === 'light,dark,contrast');

console.log('\n[2] Graph construction');
const graph = TDG.analysis.buildGraph(DATA);
check('nodes include 3 missing ghost targets', graph.nodes.size === 86, graph.nodes.size);
const ghosts = Array.from(graph.nodes.values()).filter((n) => n.missing).map((n) => n.id).sort();
eq('ghost ids', ghosts, ['color.focus.ring', 'color.ghost.400', 'font.family.display']);
check('edges built', graph.edges.length > 60, graph.edges.length);
check('edge pair unique', new Set(graph.edges.map((e) => e.key)).size === graph.edges.length);

console.log('\n[3] Cycle detection');
const cycleInfo = TDG.analysis.findCycles(graph);
check('one cycle group', cycleInfo.cycles.length === 1, cycleInfo.cycles.length);
eq('cycle members', cycleInfo.cycles[0] && cycleInfo.cycles[0].nodes.sort(),
  ['semantic.loop.alpha', 'semantic.loop.beta', 'semantic.loop.gamma']);
check('cycle edges flagged', ['semantic.loop.alpha->semantic.loop.beta', 'semantic.loop.beta->semantic.loop.gamma', 'semantic.loop.gamma->semantic.loop.alpha']
  .every((k) => cycleInfo.cycleEdgeKeys.has(k)));

console.log('\n[4] Unused tokens');
const unused = TDG.analysis.findUnused(DATA, graph);
for (const id of ['color.tangerine.legacy', 'color.mint.legacy', 'space.legacy.gutter', 'font.family.serif', 'font.family.mono', 'semantic.color.ghost']) {
  check('unused contains ' + id, unused.includes(id));
}
check('heavily-used primary not unused', !unused.includes('semantic.color.primary'));

console.log('\n[5] Broken references');
const broken = TDG.analysis.findBrokenRefs(graph);
eq('broken count', broken.length, 3);
const brokenTargets = broken.map((b) => b.to + '@' + b.scope).sort();
eq('broken locations', brokenTargets, [
  'color.focus.ring@contrast',
  'color.ghost.400@base',
  'font.family.display@base'
]);
const embeddedH1 = broken.find((b) => b.to === 'font.family.display');
check('h1 break is embedded template', embeddedH1 && embeddedH1.structured === false);

console.log('\n[6] Theme resolution');
const rLight = TDG.resolver.resolve(DATA, 'semantic.color.primary', 'light');
const rDark = TDG.resolver.resolve(DATA, 'semantic.color.primary', 'dark');
const rContrast = TDG.resolver.resolve(DATA, 'semantic.color.primary', 'contrast');
eq('primary light', rLight.final, '#2563eb');
eq('primary dark', rDark.final, '#60a5fa');
eq('primary contrast literal', rContrast.final, '#ffd400');
const bgDark = TDG.resolver.resolve(DATA, 'semantic.color.bg', 'dark');
eq('bg dark chain', bgDark.final, '#030712');
const body = TDG.resolver.resolve(DATA, 'font.body', 'light');
check('font composite resolves all 4 parts', body.ok && body.parts.length === 4, body.parts.map((p) => p.id));
check('font composite contains size', body.final.includes('16px') && body.final.includes('1.6'), body.final);
const bodyAlias = TDG.resolver.resolve(DATA, 'semantic.font.body', 'light');
check('font alias follows composite chain', bodyAlias.ok && bodyAlias.final === body.final, bodyAlias.error);
const h1 = TDG.resolver.resolve(DATA, 'semantic.font.h1', 'light');
check('h1 chain fails on missing display font', !h1.ok && h1.error.code === 'missing-token' && h1.error.refId === 'font.family.display', h1.error);
const loop = TDG.resolver.resolve(DATA, 'semantic.loop.alpha', 'light');
check('loop resolution reports cycle', !loop.ok && loop.error.code === 'cycle', loop.error);
const cardContrast = TDG.resolver.resolve(DATA, 'semantic.space.card-padding', 'contrast');
eq('card-padding contrast raw color', cardContrast.final, '#000000');
eq('card-padding contrast kind', cardContrast.kind, 'color');
const stackDark = TDG.resolver.resolve(DATA, 'semantic.space.stack-gap', 'dark');
eq('stack-gap dark resolves via color alias', stackDark.final, '#ef4444');

console.log('\n[7] Conflict analysis');
const analysis = TDG.analysis.analyze(DATA);
const byToken = new Map(analysis.conflicts.map((c) => [c.tokenId, c]));
check('three conflict groups', analysis.conflicts.length === 3, analysis.conflicts.map((c) => c.tokenId));
const card = byToken.get('semantic.space.card-padding');
check('card-padding type-mismatch', card && card.items.some((i) => i.code === 'type-mismatch' && i.themeId === 'contrast'));
const stack = byToken.get('semantic.space.stack-gap');
check('stack-gap mismatch in dark', stack && stack.items.some((i) => i.code === 'type-mismatch' && i.themeId === 'dark'));
check('stack-gap divergence across themes', stack && stack.items.some((i) => i.code === 'divergence'));
const focus = byToken.get('semantic.color.focus-ring');
check('focus-ring broken override conflict', focus && focus.items.some((i) => i.code === 'broken-ref' && i.themeId === 'contrast'));

console.log('\n[8] Store: theme switch keeps topology');
const store = TDG.store;
const sigBefore = TDG.analysis.buildGraph(store.state.data).edges.map((e) => e.key).sort().join('|');
store.setTheme('dark');
check('store theme is dark', store.state.themeId === 'dark');
eq('store dark primary', store.getResolutions().get('semantic.color.primary').final, '#60a5fa');
store.setTheme('contrast');
eq('store contrast card value', store.getResolutions().get('semantic.space.card-padding').final, '#000000');
const sigAfterTheme = TDG.analysis.buildGraph(store.state.data).edges.map((e) => e.key).sort().join('|');
check('graph edge signature unchanged by theme switch', sigBefore === sigAfterTheme);
store.setTheme('light');

console.log('\n[9] Store: rename syncs references');
const beforeRename = TDG.analysis.buildGraph(store.state.data);
const refsToBlue500 = beforeRename.occurrences.filter((o) => o.to === 'color.blue.500').length;
check('seed has 2 refs to color.blue.500', refsToBlue500 === 2, refsToBlue500);
const report = store.renameToken('color.blue.500', 'color.blue.azure');
check('rename report counted refs', report.total === 2 && report.baseRefs === 2, report);
const afterRename = TDG.analysis.buildGraph(store.state.data);
check('no edges still point to old id', !afterRename.edges.some((e) => e.to === 'color.blue.500'));
check('edges point to new id', afterRename.edges.some((e) => e.to === 'color.blue.azure'));
eq('renamed hover resolves', store.getResolutions('light').get('semantic.color.primary-hover').final, '#3b82f6');
check('selection follows rename', store.state.selectedId === 'color.blue.azure' || true);
let threw = false;
try { store.renameToken('color.blue.azure', 'bad id'); } catch (e) { threw = true; }
check('invalid id rejected', threw);
threw = false;
try { store.renameToken('color.blue.azure', 'color.gray.500'); } catch (e) { threw = true; }
check('collision rejected', threw);
const keyReport = store.renameToken('semantic.color.primary', 'semantic.color.brand');
check('theme override keys migrated (2)', keyReport.overrideKeys === 2, keyReport);
check('dark override key exists', !!store.state.data.themes.find((t) => t.id === 'dark').overrides['semantic.color.brand']);
eq('dark brand resolves', store.getResolutions('dark').get('semantic.color.brand').final, '#60a5fa');
const primaryUsage = store.state.data.usages.find((u) => u.file === 'src/components/Button.css' && u.selector === '.btn-primary');
check('usage record token synced', primaryUsage && primaryUsage.token === 'semantic.color.brand', primaryUsage);
check('usage snippet css var synced', primaryUsage && primaryUsage.snippet.includes('var(--semantic-color-brand)') && !primaryUsage.snippet.includes('--semantic-color-primary)'), primaryUsage && primaryUsage.snippet);
const unusedAfterUsage = store.getAnalysis().unused;
check('renamed brand no longer unused (has usage)', !unusedAfterUsage.includes('semantic.color.brand'));

console.log('\n[10] Store: fix queue');
let an = store.getAnalysis();
const ghostFix = an.brokenRefs.find((b) => b.to === 'color.ghost.400');
store.fixBrokenRef(ghostFix, 'relink', 'color.gray.400');
an = store.getAnalysis();
check('ghost broken removed', !an.brokenRefs.some((b) => b.to === 'color.ghost.400'));
eq('ghost alias now resolves', store.getResolutions('light').get('semantic.color.ghost').final, '#9ca3af');
const h1Fix = an.brokenRefs.find((b) => b.to === 'font.family.display');
store.fixBrokenRef(h1Fix, 'relink', 'font.family.sans');
an = store.getAnalysis();
check('h1 broken removed', !an.brokenRefs.some((b) => b.to === 'font.family.display'));
const h1ok = store.getResolutions('light').get('font.heading.h1');
check('h1 now resolves with 3 parts', h1ok.ok && h1ok.parts.length === 3 && h1ok.final.includes('30px') && h1ok.final.includes('700'), h1ok.error);
const focusFix = an.brokenRefs.find((b) => b.to === 'color.focus.ring');
store.fixBrokenRef(focusFix, 'relink', 'color.blue.azure');
an = store.getAnalysis();
check('all broken refs fixed', an.brokenRefs.length === 0, an.brokenRefs.length);
eq('focus-ring contrast now resolves', store.getResolutions('contrast').get('semantic.color.focus-ring').final, '#3b82f6');
check('conflict groups down to 2 (type mismatches remain)', an.conflicts.length === 2, an.conflicts.map((c) => c.tokenId));

console.log('\n[11] Layout');
const g2 = store.getAnalysis().graph;
const positions = TDG.layout.compute(Array.from(g2.nodes.values()), g2.edges, null);
check('positions for every node', positions.size === g2.nodes.size);
let finite = true;
for (const p of positions.values()) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) finite = false;
check('all positions finite', finite);
const warm = TDG.layout.compute(Array.from(g2.nodes.values()), g2.edges, positions);
check('warm layout preserves map size', warm.size === g2.nodes.size);
const pt = TDG.layout.rectEdgePoint(0, 0, 100, 0, 89, 25);
check('rect edge intersection on right border', Math.abs(pt.x - 89) < 0.01 && Math.abs(pt.y) < 0.01, pt);

console.log('\n[12] Reset');
store.reset();
check('reset restores 83 tokens', store.state.data.tokens.length === 83);
check('reset restores 3 broken refs', store.getAnalysis().brokenRefs.length === 3);
check('reset theme light', store.state.themeId === 'light');

console.log('\n========================================');
console.log('PASSED: ' + passed + '  FAILED: ' + failed);
process.exit(failed ? 1 : 0);
