import type {
  Activity,
  ChainEdge,
  ChainNode,
  ConclusionState,
  EvidenceNode,
  RelationKind,
  ReviewFlag,
  ValidationIssue,
  Workspace,
} from './types';
import {
  activeVersion,
  formatDateTime,
  RELATION_LABELS,
  uid,
} from './utils';

export interface CausalAnalysis {
  supportedNodeIds: Set<string>;
  backedEdgeIds: Set<string>;
  issues: ValidationIssue[];
  edgeStates: Map<string, ConclusionState>;
  edgeIssueIds: Map<string, string[]>;
  pendingReviewCount: number;
  completeness: number;
}

function nodeMap(nodes: ChainNode[]): Map<string, ChainNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

function causalAdjacency(edges: ChainEdge[]): Map<string, ChainEdge[]> {
  const adjacency = new Map<string, ChainEdge[]>();
  for (const edge of edges) {
    if (edge.kind !== 'causes') continue;
    if (!adjacency.has(edge.sourceId)) adjacency.set(edge.sourceId, []);
    if (!adjacency.has(edge.targetId)) adjacency.set(edge.targetId, []);
    adjacency.get(edge.sourceId)!.push(edge);
    adjacency.get(edge.targetId)!.push(edge);
  }
  return adjacency;
}

export function dependentCausalEdgeIds(
  workspace: Workspace,
  evidenceId: string,
): string[] {
  const evidence = workspace.nodes.find((node) => node.id === evidenceId);
  if (!evidence || evidence.kind !== 'evidence') return [];

  const supportedTargets = workspace.edges
    .filter((edge) => edge.kind === 'supports' && edge.sourceId === evidenceId)
    .map((edge) => edge.targetId);
  if (supportedTargets.length === 0) return [];

  const adjacency = causalAdjacency(workspace.edges);
  const affected = new Set<string>();
  const visited = new Set<string>(supportedTargets);
  const queue = [...supportedTargets];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of adjacency.get(current) ?? []) {
      if (edge.kind !== 'causes') continue;
      if (!affected.has(edge.id)) affected.add(edge.id);
      const next = edge.sourceId === current ? edge.targetId : edge.sourceId;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return [...affected];
}

function appendFlag(edge: ChainEdge, flag: ReviewFlag): ChainEdge {
  if (edge.reviewFlags.some((item) => item.id === flag.id)) return edge;
  return { ...edge, reviewFlags: [...edge.reviewFlags, flag] };
}

export function switchEvidenceVersion(
  workspace: Workspace,
  evidenceId: string,
  versionId: string,
): Workspace {
  const evidence = workspace.nodes.find(
    (node): node is EvidenceNode =>
      node.id === evidenceId && node.kind === 'evidence',
  );
  const version = evidence?.versions.find((item) => item.id === versionId);
  if (!evidence || !version) return workspace;

  const affected = new Set(dependentCausalEdgeIds(workspace, evidenceId));
  const edges = workspace.edges.map((edge) => {
    if (!affected.has(edge.id)) return edge;
    let next = {
      ...edge,
      reviewFlags: edge.reviewFlags.filter(
        (flag) =>
          !(
            flag.reason === 'evidence-version' &&
            flag.evidenceId === evidenceId
          ),
      ),
    };
    if (version.state !== 'verified') {
      next = appendFlag(next, {
        id: `flag-version-${edge.id}-${evidenceId}`,
        reason: 'evidence-version',
        evidenceId,
        detail: `证据「${evidence.title}」切换至${version.label}，该版本尚未核验。`,
      });
    }
    return next;
  });

  const tone = version.state === 'verified' ? 'success' : 'warning';
  return touchWorkspace(
    {
      ...workspace,
      nodes: workspace.nodes.map((node) =>
        node.id === evidenceId ? { ...node, activeVersionId: versionId } : node,
      ),
      edges,
    },
    {
      title: '证据版本已切换',
      detail: `「${evidence.title}」→ ${version.label}${
        affected.size > 0 ? `，同步复核 ${affected.size} 条因果结论` : ''
      }。`,
      tone,
    },
  );
}

export function deleteEvidence(
  workspace: Workspace,
  evidenceId: string,
): { workspace: Workspace; affectedCount: number } {
  const evidence = workspace.nodes.find(
    (node): node is EvidenceNode =>
      node.id === evidenceId && node.kind === 'evidence',
  );
  if (!evidence) return { workspace, affectedCount: 0 };

  const affected = new Set(dependentCausalEdgeIds(workspace, evidenceId));
  const nodes = workspace.nodes.filter((node) => node.id !== evidenceId);
  const edges = workspace.edges
    .filter(
      (edge) =>
        edge.sourceId !== evidenceId && edge.targetId !== evidenceId,
    )
    .map((edge) => {
      if (!affected.has(edge.id)) return edge;
      return appendFlag(edge, {
        id: `flag-deleted-${edge.id}-${evidenceId}-${Date.now()}`,
        reason: 'evidence-deleted',
        evidenceId,
        detail: `关键证据「${evidence.title}」已删除，结论需要重新核验。`,
      });
    });

  return {
    workspace: touchWorkspace(
      { ...workspace, nodes, edges },
      {
        title: '关键证据已删除',
        detail: `「${evidence.title}」已移除，${affected.size} 条依赖结论进入待复核。`,
        tone: 'warning',
      },
    ),
    affectedCount: affected.size,
  };
}

export function clearEdgeReview(
  workspace: Workspace,
  edgeId: string,
): Workspace {
  return touchWorkspace(
    {
      ...workspace,
      edges: workspace.edges.map((edge) =>
        edge.id === edgeId ? { ...edge, reviewFlags: [] } : edge,
      ),
    },
    {
      title: '因果结论已复核',
      detail: '复核标记已清除，系统将按当前证据重新计算结论状态。',
      tone: 'success',
    },
  );
}

export function validateWorkspace(workspace: Workspace): CausalAnalysis {
  const byId = nodeMap(workspace.nodes);
  const issues: ValidationIssue[] = [];
  const edgeIssueIds = new Map<string, string[]>();
  const supportedNodeIds = new Set<string>();

  for (const edge of workspace.edges) {
    if (
      edge.kind === 'supports' &&
      byId.get(edge.sourceId)?.kind === 'evidence' &&
      byId.has(edge.targetId)
    ) {
      supportedNodeIds.add(edge.targetId);
    }
  }

  const backedEdgeIds = new Set<string>();
  for (const edge of workspace.edges) {
    if (
      edge.kind === 'causes' &&
      supportedNodeIds.has(edge.sourceId) &&
      supportedNodeIds.has(edge.targetId)
    ) {
      backedEdgeIds.add(edge.id);
    }
  }
  const unsupportedEdges = workspace.edges.filter(
    (edge) => edge.kind === 'causes' && !backedEdgeIds.has(edge.id),
  );

  if (unsupportedEdges.length > 0) {
    const issueId = 'unsupported-causal-chain';
    const sourceTitles = unsupportedEdges.map((edge) => {
      const source = byId.get(edge.sourceId);
      const target = byId.get(edge.targetId);
      return `${source?.title ?? '未知节点'} → ${target?.title ?? '未知节点'}`;
    });
    issues.push({
      id: issueId,
      code: 'unsupported-chain',
      severity: 'critical',
      title: '检测到无证据因果链',
      detail: `${sourceTitles.join('、')} 的起点或终点尚无证据佐证，不能作为已证实结论。`,
      edgeIds: unsupportedEdges.map((edge) => edge.id),
      nodeIds: [
        ...new Set(
          unsupportedEdges.flatMap((edge) => [edge.sourceId, edge.targetId]),
        ),
      ],
    });
    for (const edge of unsupportedEdges) {
      edgeIssueIds.set(edge.id, [
        ...(edgeIssueIds.get(edge.id) ?? []),
        issueId,
      ]);
    }
  }

  const temporalEdges: ChainEdge[] = [];
  for (const edge of workspace.edges) {
    if (edge.kind !== 'causes') continue;
    const source = byId.get(edge.sourceId);
    const target = byId.get(edge.targetId);
    if (
      !source ||
      !target ||
      source.kind === 'evidence' ||
      target.kind === 'evidence'
    ) {
      continue;
    }
    if (new Date(source.occurredAt).getTime() >= new Date(target.occurredAt).getTime()) {
      temporalEdges.push(edge);
    }
  }

  if (temporalEdges.length > 0) {
    const issueId = 'temporal-inversion';
    const first = temporalEdges[0];
    const source = byId.get(first.sourceId)!;
    const target = byId.get(first.targetId)!;
    const sourceTime =
      source.kind !== 'evidence' ? formatDateTime(source.occurredAt) : '';
    const targetTime =
      target.kind !== 'evidence' ? formatDateTime(target.occurredAt) : '';
    issues.push({
      id: issueId,
      code: 'temporal-inversion',
      severity: 'critical',
      title: '检测到时间倒置',
      detail: `${temporalEdges.length} 条因果连线使结果早于原因。${source.title}（${sourceTime}）不应导致 ${target.title}（${targetTime}）。`,
      edgeIds: temporalEdges.map((edge) => edge.id),
      nodeIds: temporalEdges.map((edge) => edge.sourceId),
    });
    for (const edge of temporalEdges) {
      edgeIssueIds.set(edge.id, [
        ...(edgeIssueIds.get(edge.id) ?? []),
        issueId,
      ]);
    }
  }

  const assertedHypotheses = workspace.nodes.filter(
    (node) => node.kind === 'hypothesis' && node.state === 'asserted',
  );
  if (assertedHypotheses.length > 0) {
    const issueId = 'hypothesis-as-fact';
    const linkedEdges = workspace.edges.filter(
      (edge) =>
        edge.kind === 'causes' &&
        (assertedHypotheses.some((node) => node.id === edge.sourceId) ||
          assertedHypotheses.some((node) => node.id === edge.targetId)),
    );
    const titles = assertedHypotheses.map((node) => `「${node.title}」`);
    issues.push({
      id: issueId,
      code: 'hypothesis-as-fact',
      severity: 'critical',
      title: '待确认假设被当成事实',
      detail: `${titles.join('、')} 已标记为事实并参与因果推断，需补充证据或恢复为待确认状态。`,
      edgeIds: linkedEdges.map((edge) => edge.id),
      nodeIds: assertedHypotheses.map((node) => node.id),
    });
    for (const edge of linkedEdges) {
      edgeIssueIds.set(edge.id, [
        ...(edgeIssueIds.get(edge.id) ?? []),
        issueId,
      ]);
    }
  }

  const disputedEvidence = workspace.nodes.filter(
    (node): node is EvidenceNode =>
      node.kind === 'evidence' && activeVersion(node)?.state === 'disputed',
  );
  if (disputedEvidence.length > 0) {
    const issueId = 'evidence-disputed';
    const edges = workspace.edges.filter(
      (edge) =>
        edge.kind === 'supports' &&
        disputedEvidence.some((node) => node.id === edge.sourceId),
    );
    issues.push({
      id: issueId,
      code: 'evidence-disputed',
      severity: 'warning',
      title: '证据版本存在争议',
      detail: disputedEvidence
        .map((node) => `「${node.title}」的当前版本存在争议`)
        .join('；'),
      edgeIds: edges.map((edge) => edge.id),
      nodeIds: disputedEvidence.map((node) => node.id),
    });
  }

  const edgeStates = new Map<string, ConclusionState>();
  for (const edge of workspace.edges) {
    if (edge.kind !== 'causes') continue;
    const temporal = temporalEdges.some((item) => item.id === edge.id);
    const source = byId.get(edge.sourceId);
    const target = byId.get(edge.targetId);
    const usesHypothesis =
      source?.kind === 'hypothesis' || target?.kind === 'hypothesis';

    let state: ConclusionState;
    if (edge.reviewFlags.length > 0) state = 'pending-review';
    else if (temporal) state = 'temporal-conflict';
    else if (!backedEdgeIds.has(edge.id)) state = 'unsupported';
    else if (usesHypothesis) state = 'assumption';
    else state = 'stable';
    edgeStates.set(edge.id, state);
  }

  const causalEdges = workspace.edges.filter((edge) => edge.kind === 'causes');
  const completeness =
    causalEdges.length === 0
      ? 100
      : Math.round((backedEdgeIds.size / causalEdges.length) * 100);

  return {
    supportedNodeIds,
    backedEdgeIds,
    issues,
    edgeStates,
    edgeIssueIds,
    pendingReviewCount: causalEdges.filter(
      (edge) => edge.reviewFlags.length > 0,
    ).length,
    completeness,
  };
}

export function relationError(
  source: ChainNode,
  target: ChainNode,
  relation: RelationKind,
): string | null {
  if (source.id === target.id) return '不能连接到节点自身';
  if (relation === 'causes') {
    if (source.kind === 'evidence' || target.kind === 'evidence') {
      return '“导致”关系只能连接事件或假设';
    }
    return null;
  }
  if (relation === 'supports') {
    if (source.kind !== 'evidence') return '只有证据节点可以“佐证”其他节点';
    if (target.kind === 'evidence') return '证据不能佐证另一条证据';
    return null;
  }
  if (source.kind === 'evidence' || source.kind === 'hypothesis') {
    if (target.kind === 'evidence') return '“排除”关系不能指向证据节点';
    return null;
  }
  return '“排除”关系应由证据或假设发起';
}

export function addActivity(
  workspace: Workspace,
  activity: Omit<Activity, 'id' | 'at'>,
): Workspace {
  return touchWorkspace(workspace, activity);
}

function touchWorkspace(
  workspace: Workspace,
  activity?: Omit<Activity, 'id' | 'at'>,
): Workspace {
  const at = new Date().toISOString();
  return {
    ...workspace,
    updatedAt: at,
    activity: activity
      ? [
          {
            ...activity,
            id: uid('activity'),
            at,
          },
          ...workspace.activity,
        ].slice(0, 30)
      : workspace.activity,
  };
}

export function describeRelation(edge: ChainEdge, nodes: ChainNode[]): string {
  const source = nodes.find((node) => node.id === edge.sourceId)?.title ?? '?';
  const target = nodes.find((node) => node.id === edge.targetId)?.title ?? '?';
  return `${source} ${RELATION_LABELS[edge.kind]} ${target}`;
}
