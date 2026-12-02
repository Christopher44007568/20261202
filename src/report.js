// 溯源报告导出：每条结论列出全部来源路径，争议结论不会被折叠成单一状态。

import {
  NODE_STATUS,
  STATUS_LABEL,
  activeMaterialVersion,
  getMaterial,
  getMaterialVersion,
  getNode,
} from './engine.js';
import { analyze } from './analysis.js';

function edgeText(doc, edgeId) {
  const edge = doc.edges.find((item) => item.id === edgeId);
  if (!edge) return `[缺失连线 ${edgeId}]`;
  const arrow = edge.relation === 'refutes' ? '-反驳->' : '-支持->';
  const node = getNode(doc, edge.target);
  return `${arrow} ${node ? node.title : edge.target}`;
}

function pathToText(doc, path) {
  const root = getMaterial(doc, path.root.materialId);
  const version = root && getMaterialVersion(root, path.root.versionId);
  const versionText = version ? `（材料版本 v${version.index}）` : '（版本缺失）';
  const head = root ? `${root.title}${versionText}` : path.root.materialId;
  const chain = path.edges.map((edgeId) => edgeText(doc, edgeId)).join(' ');
  const tag = path.relation === 'refutes' ? '[反驳路径]' : '[支持路径]';
  const staleTag = path.stale ? ' [含过期依据]' : '';
  return `${tag}${staleTag} ${head} ${chain}`;
}

export function buildReportData(doc) {
  const { statuses, staleNodes, cycles, truncated, maxPaths } = analyze(doc);
  const conclusions = doc.nodes.filter((node) => node.type === 'conclusion');
  return {
    generatedAt: new Date().toISOString(),
    summary: {
      nodeCount: doc.nodes.length,
      edgeCount: doc.edges.length,
      conclusionCount: conclusions.length,
      staleNodeCount: staleNodes.length,
      cycleCount: cycles.length,
      pathLimit: maxPaths,
      truncated,
    },
    conclusions: conclusions.map((node) => {
      const entry = statuses[node.id];
      return {
        conclusionId: node.id,
        title: node.title,
        detail: node.detail,
        status: entry.status,
        statusLabel: STATUS_LABEL[entry.status],
        contested: entry.status === NODE_STATUS.CONTESTED,
        staleBasis: entry.staleBasis,
        supportPathCount: entry.currentPaths.filter((p) => p.relation === 'supports').length,
        refutePathCount: entry.currentPaths.filter((p) => p.relation === 'refutes').length,
        stalePathCount: entry.stalePaths.length,
        sourcePaths: [...entry.currentPaths, ...entry.stalePaths].map((path) => ({
          relation: path.relation,
          refuteCount: path.refuteCount,
          stale: path.stale,
          rootMaterialId: path.root.materialId,
          rootMaterialTitle: getMaterial(doc, path.root.materialId)?.title || null,
          rootVersionId: path.root.versionId,
          rootVersionIndex: path.root.versionIndex,
          nodeIds: path.nodeIds,
          nodeTitles: path.nodeIds.map((id) => getNode(doc, id)?.title || id),
          edges: path.edges,
          text: pathToText(doc, path),
        })),
      };
    }),
    cycles,
  };
}

export function exportJSON(doc) {
  return JSON.stringify(buildReportData(doc), null, 2);
}

export function exportMarkdown(doc) {
  const data = buildReportData(doc);
  const lines = [];
  lines.push('# 证据溯源报告');
  lines.push('');
  lines.push(`生成时间：${data.generatedAt}`);
  lines.push('');
  lines.push('## 概览');
  lines.push('');
  lines.push(`- 节点 ${data.summary.nodeCount} 个，连线 ${data.summary.edgeCount} 条`);
  lines.push(`- 结论 ${data.summary.conclusionCount} 条，含过期依据节点 ${data.summary.staleNodeCount} 个`);
  lines.push(`- 环路 ${data.summary.cycleCount} 处${data.summary.truncated ? `，路径枚举达到上限 ${data.summary.pathLimit} 已截断` : ''}`);
  lines.push('');
  lines.push('## 结论与全部来源路径');
  lines.push('');
  for (const item of data.conclusions) {
    lines.push(`### ${item.title}`);
    lines.push('');
    lines.push(`- 状态：**${item.statusLabel}**`);
    if (item.contested) {
      lines.push(`- 注意：该结论同时存在 ${item.supportPathCount} 条支持路径与 ${item.refutePathCount} 条反驳路径，不能按单一状态处理`);
    }
    lines.push(`- 支持路径 ${item.supportPathCount} 条 / 反驳路径 ${item.refutePathCount} 条 / 过期路径 ${item.stalePathCount} 条`);
    if (item.detail) lines.push(`- 备注：${item.detail}`);
    if (item.sourcePaths.length === 0) {
      lines.push('- 来源路径：无（该结论缺少可追溯的材料来源）');
    } else {
      lines.push('- 全部来源路径：');
      item.sourcePaths.forEach((path, index) => {
        lines.push(`  ${index + 1}. ${path.text}`);
      });
    }
    lines.push('');
  }
  if (data.cycles.length > 0) {
    lines.push('## 图结构警告');
    lines.push('');
    lines.push(`检测到 ${data.cycles.length} 处环路，溯源图应为有向无环结构，请检查：`);
    for (const cycle of data.cycles) {
      const names = cycle.map((id) => getNode(doc, id)?.title || id).join(' -> ');
      lines.push(`- ${names}`);
    }
  }
  return lines.join('\n');
}
