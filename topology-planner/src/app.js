import { TopologyModel } from './model.js';
import { parseSnapshot, verifyRoundTrip, downloadSnapshot } from './io.js';
import { TopologyCanvas } from './components/topology-canvas.js';
import { InspectorPanel } from './components/inspector-panel.js';
import { DiagnosticList } from './components/diagnostic-list.js';
import { TopologyToolbar } from './components/topology-toolbar.js';

customElements.define('topology-canvas', TopologyCanvas);
customElements.define('inspector-panel', InspectorPanel);
customElements.define('diagnostic-list', DiagnosticList);
customElements.define('topology-toolbar', TopologyToolbar);

const SAMPLE_URL = new URL('../data/sample.json', import.meta.url);

async function loadSample() {
  const response = await fetch(SAMPLE_URL);
  if (!response.ok) {
    throw new Error(`样例加载失败：HTTP ${response.status}`);
  }
  return response.json();
}

function wireApplication(sampleData) {
  const model = new TopologyModel(sampleData);
  const canvas = document.querySelector('topology-canvas');
  const inspector = document.querySelector('inspector-panel');
  const diagnosticList = document.querySelector('diagnostic-list');
  const toolbar = document.querySelector('topology-toolbar');

  canvas.setModel(model);
  inspector.setModel(model);
  diagnosticList.setModel(model);

  canvas.addEventListener('node-selected', (event) => {
    inspector.showNode(event.detail.nodeId);
  });
  canvas.addEventListener('node-zone-changed', (event) => {
    inspector.showNode(event.detail.nodeId);
  });
  diagnosticList.addEventListener('focus-node', (event) => {
    canvas.selectNode(event.detail.nodeId);
    inspector.showNode(event.detail.nodeId);
  });

  toolbar.addEventListener('export-requested', () => {
    const snapshot = model.exportSnapshot();
    downloadSnapshot(snapshot);
    toolbar.setStatus(
      `已导出：节点 ${snapshot.nodes.length}、连线 ${snapshot.links.length}、诊断 ${snapshot.diagnosticSummary.total}`,
      'ok'
    );
  });

  toolbar.addEventListener('import-requested', (event) => {
    try {
      const snapshot = parseSnapshot(event.detail.text);
      const report = verifyRoundTrip(snapshot);
      if (!report.pass) {
        toolbar.setStatus('往返校验失败：诊断数量与快照不一致', 'fail');
        return;
      }
      model.replaceAll(snapshot);
      canvas.selectNode(null);
      inspector.showNode(null);
      const counts = report.checks
        .filter((check) => ['nodes', 'links', 'diagnostics'].includes(check.name))
        .map((check) => `${check.name}=${check.actual}`)
        .join('，');
      toolbar.setStatus(`导入成功，往返校验一致（${counts}）`, 'ok');
    } catch (error) {
      toolbar.setStatus(error.message, 'fail');
    }
  });

  toolbar.addEventListener('reload-requested', async () => {
    const fresh = await loadSample();
    model.replaceAll(fresh);
    canvas.selectNode(null);
    inspector.showNode(null);
    toolbar.setStatus('已重新载入本地样例', 'ok');
  });
}

loadSample()
  .then(wireApplication)
  .catch((error) => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<p style="color:#dc2626;font-family:sans-serif">${error.message}。请通过静态服务器打开（npm start）。</p>`
    );
  });
