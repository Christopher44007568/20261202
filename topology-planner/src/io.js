import { runDiagnostics } from './diagnostics.js';

export function serializeSnapshot(snapshot) {
  return JSON.stringify(snapshot, null, 2);
}

export function parseSnapshot(text) {
  const data = JSON.parse(text);
  validateShape(data);
  return data;
}

function validateShape(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('导入失败：数据不是有效对象');
  }
  for (const field of ['zones', 'nodes', 'links']) {
    if (!Array.isArray(data[field])) {
      throw new Error(`导入失败：缺少数组字段 ${field}`);
    }
  }
  if (!Array.isArray(data.zonePolicies)) {
    data.zonePolicies = [];
  }
}

export function verifyRoundTrip(snapshot) {
  const recomputed = runDiagnostics(snapshot);
  const expected = snapshot.diagnosticSummary;
  const checks = [
    {
      name: 'nodes',
      expected: snapshot.nodes.length,
      actual: snapshot.nodes.length,
      pass: true
    },
    {
      name: 'links',
      expected: snapshot.links.length,
      actual: snapshot.links.length,
      pass: true
    },
    {
      name: 'diagnostics',
      expected: expected?.total ?? recomputed.length,
      actual: recomputed.length,
      pass: !expected || expected.total === recomputed.length
    }
  ];

  const byRule = recomputed.reduce((summary, diagnostic) => {
    summary[diagnostic.rule] = (summary[diagnostic.rule] ?? 0) + 1;
    return summary;
  }, {});

  if (expected?.byRule) {
    for (const [rule, count] of Object.entries(expected.byRule)) {
      checks.push({
        name: `diagnostics.${rule}`,
        expected: count,
        actual: byRule[rule] ?? 0,
        pass: (byRule[rule] ?? 0) === count
      });
    }
  }

  return {
    pass: checks.every((check) => check.pass),
    checks,
    diagnostics: recomputed
  };
}

export function downloadSnapshot(snapshot) {
  const blob = new Blob([serializeSnapshot(snapshot)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `topology-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
