// 内置示例：演示材料版本切换、争议结论（同时被支持与反驳）与过期依据。

import {
  addEdge,
  addMaterialVersion,
  addNode,
  attachBasis,
  createDocument,
  setActiveMaterialVersion,
} from './engine.js';

export function buildSampleDocument() {
  const doc = createDocument();

  const log = addNode(doc, {
    id: 'mat_log', type: 'material', title: '服务器访问日志',
    x: 60, y: 80, content: '',
  });
  const logV1 = addMaterialVersion(doc, log.id, {
    content: '2026-11-28 10:02 来源 IP 10.0.0.5 登录成功',
    note: '初版日志导出',
  }, log);
  const logV2 = addMaterialVersion(doc, log.id, {
    content: '2026-11-28 10:02 来源 IP 10.0.0.5 登录成功；10:09 同一账号从 10.0.0.9 再次登录',
    note: '补全第二次登录记录',
  }, log);

  const policy = addNode(doc, {
    id: 'mat_policy', type: 'material', title: '账号安全策略',
    x: 60, y: 300,
  });
  addMaterialVersion(doc, policy.id, {
    content: '同一账号 10 分钟内异地登录需触发复核',
    note: 'v1 策略',
  }, policy);

  const asset = addNode(doc, {
    id: 'mat_asset', type: 'material', title: 'VPN 资产台账',
    x: 60, y: 500,
  });
  addMaterialVersion(doc, asset.id, {
    content: '10.0.0.5 与 10.0.0.9 均登记为公司 VPN 出口地址',
    note: '网络组导出',
  }, asset);

  const normalize = addNode(doc, {
    id: 'proc_norm', type: 'process', title: '日志标准化与去重',
    detail: '统一时间格式，按账号聚合登录事件', x: 340, y: 80,
  });
  const claimIp = addNode(doc, {
    id: 'asrt_ip', type: 'assertion', title: '断言：账号在 10 分钟内异地登录',
    detail: '两条登录记录来源 IP 不同', x: 620, y: 80,
  });
  const claimPolicy = addNode(doc, {
    id: 'asrt_policy', type: 'assertion', title: '断言：事件触发策略复核条件',
    x: 620, y: 300,
  });
  const conclusion = addNode(doc, {
    id: 'concl_risk', type: 'conclusion', title: '结论：该账号存在凭据泄露风险',
    detail: '需要结合更多证据定级', x: 900, y: 190,
  });
  const counterClaim = addNode(doc, {
    id: 'asrt_vpn', type: 'assertion', title: '断言：两次登录来自同一 VPN 出口',
    detail: '资产台账显示两个 IP 均属公司 VPN 池', x: 620, y: 470,
  });

  addEdge(doc, { source: log.id, target: normalize.id, relation: 'supports' });
  addEdge(doc, { source: normalize.id, target: claimIp.id, relation: 'supports' });
  addEdge(doc, { source: policy.id, target: claimPolicy.id, relation: 'supports' });
  addEdge(doc, { source: claimIp.id, target: conclusion.id, relation: 'supports' });
  addEdge(doc, { source: claimPolicy.id, target: conclusion.id, relation: 'supports' });
  addEdge(doc, { source: counterClaim.id, target: conclusion.id, relation: 'refutes' });
  addEdge(doc, { source: asset.id, target: counterClaim.id, relation: 'supports' });

  // 断言登记其依据材料版本；故意保留对日志 v1 的引用以演示“过期依据”。
  setActiveMaterialVersion(doc, log.id, logV2.id);
  attachBasis(doc, claimIp.id, log.id, logV1.id);
  attachBasis(doc, claimPolicy.id, policy.id, policy.activeVersionId);

  return doc;
}
