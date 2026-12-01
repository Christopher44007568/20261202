import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { runDiagnostics } from '../src/diagnostics.js';
import { TopologyModel } from '../src/model.js';
import { parseSnapshot, serializeSnapshot, verifyRoundTrip } from '../src/io.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, '../data/sample.json'), 'utf8'));

function rulesOf(diagnostics) {
  return diagnostics.map((item) => item.rule).sort();
}

test('样例数据精确产出三条预期诊断', () => {
  const diagnostics = runDiagnostics(sample);
  assert.equal(diagnostics.length, sample.expectedDiagnostics.length);
  assert.deepEqual(rulesOf(diagnostics), ['illegal-zone', 'no-egress', 'port-overusage']);

  const illegal = diagnostics.find((item) => item.rule === 'illegal-zone');
  assert.equal(illegal.target, 'lk-9');

  const overusage = diagnostics.find((item) => item.rule === 'port-overusage');
  assert.equal(overusage.target, 'sw-dmz/ge2');
  assert.equal(overusage.used, 130);

  const noEgress = diagnostics.find((item) => item.rule === 'no-egress');
  assert.ok(noEgress.target.includes('h-iso'));
  assert.deepEqual(noEgress.nodeIds.sort(), ['h-iso', 'h-iso2']);
});

test('主机移动到未放通的新分区后，相关诊断立即重算', () => {
  const model = new TopologyModel(sample);
  const initialCount = model.diagnostics.length;

  const changed = model.moveNodeToZone('h-db', 'untrust');
  assert.equal(changed, true);
  assert.equal(model.getNode('h-db').zone, 'untrust');

  const illegal = model.diagnostics.filter((item) => item.rule === 'illegal-zone');
  assert.ok(
    illegal.some((item) => item.linkId === 'lk-7'),
    'lk-7 应因 trust↔untrust 双向策略缺失而变为非法连接'
  );
  assert.notEqual(model.diagnostics.length, initialCount);
});

test('节点移回原分区后诊断恢复基线', () => {
  const model = new TopologyModel(sample);
  model.moveNodeToZone('h-web', 'trust');
  model.moveNodeToZone('h-web', 'dmz');
  assert.deepEqual(
    model.diagnostics.map((item) => item.id).sort(),
    runDiagnostics(sample).map((item) => item.id).sort()
  );
});

test('端口超配按带宽累计判定，并能随变更消除', () => {
  const model = new TopologyModel(sample);
  assert.ok(
    model.diagnostics.some((item) => item.target === 'sw-dmz/ge2')
  );

  const link = model.getLink('lk-4');
  link.bandwidth = 20;
  model.recompute();
  assert.ok(
    !model.diagnostics.some((item) => item.target === 'sw-dmz/ge2')
  );
});

test('导出快照重新导入后节点、连线、诊断数量一致', () => {
  const model = new TopologyModel(sample);
  const snapshot = model.exportSnapshot();
  const text = serializeSnapshot(snapshot);
  const reimported = parseSnapshot(text);

  assert.equal(reimported.nodes.length, snapshot.nodes.length);
  assert.equal(reimported.links.length, snapshot.links.length);

  const report = verifyRoundTrip(reimported);
  assert.equal(report.pass, true);
  assert.equal(
    report.checks.find((check) => check.name === 'nodes').actual,
    snapshot.nodes.length
  );
  assert.equal(
    report.checks.find((check) => check.name === 'links').actual,
    snapshot.links.length
  );
  assert.equal(
    report.checks.find((check) => check.name === 'diagnostics').actual,
    snapshot.diagnosticSummary.total
  );
});

test('无 WAN 出口的孤立组件可被无出口子网规则识别', () => {
  const tiny = {
    zones: [{ id: 'z', name: 'Z', bounds: { x: 0, y: 0, width: 10, height: 10 } }],
    zonePolicies: [],
    nodes: [
      {
        id: 'a', type: 'host', name: 'A', zone: 'z',
        position: { x: 0, y: 0 },
        ports: [{ id: 'p0', name: 'p0', capacity: 100 }]
      }
    ],
    links: []
  };
  const diagnostics = runDiagnostics(tiny);
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].rule, 'no-egress');
});
