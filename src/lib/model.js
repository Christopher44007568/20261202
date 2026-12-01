const TITLE_STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'and', 'in', 'on', 'for']);

export function cleanText(value) {
  if (value == null) return '';
  return String(value)
    .replace(/\\[a-zA-Z]+\s*/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDoi(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
    .replace(/^doi:\s*/, '')
    .trim();
}

export function normalizeTitle(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleTokens(value) {
  return normalizeTitle(value)
    .split(' ')
    .filter((token) => token && !TITLE_STOP_WORDS.has(token));
}

function normalizeAuthors(value) {
  if (Array.isArray(value)) {
    return value.map(cleanText).filter(Boolean);
  }
  const text = cleanText(value);
  if (!text) return [];
  if (text.includes(' and ')) return text.split(/\s+and\s+/i).map(cleanText).filter(Boolean);
  if (text.includes(';')) return text.split(';').map(cleanText).filter(Boolean);
  return [text];
}

function normalizeReferenceList(value) {
  if (value == null || value === '') return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((item) => {
    if (item && typeof item === 'object') return [item];
    return String(item)
      .split(/\s*[;|]\s*/)
      .map(cleanText)
      .filter(Boolean);
  });
}

export function normalizeEntry(raw = {}, index = 0) {
  const authors = normalizeAuthors(raw.authors ?? raw.author ?? raw.creator);
  const authorSource = raw.authorText ?? raw.author ?? '';
  const authorText = authorSource
    ? cleanText(authorSource)
    : authors.length > 2
      ? `${authors[0]} 等`
      : authors.join('; ');
  const id = cleanText(raw.id ?? raw.key ?? raw.citationKey ?? raw.citekey ?? `entry-${index + 1}`);
  const yearSource = raw.year ?? raw.date ?? raw.publicationDate ?? '';
  const yearMatch = cleanText(yearSource).match(/\d{4}/);

  return {
    id: id || `entry-${index + 1}`,
    key: cleanText(raw.key ?? raw.citationKey ?? raw.citekey ?? id),
    title: cleanText(raw.title ?? raw.name ?? raw.label ?? '未命名文献'),
    authors,
    authorText,
    year: yearMatch ? yearMatch[0] : '',
    venue: cleanText(raw.venue ?? raw.journal ?? raw.booktitle ?? raw.publisher ?? raw.containerTitle),
    doi: cleanText(raw.doi ?? raw.DOI ?? ''),
    url: cleanText(raw.url ?? raw.link ?? ''),
    type: cleanText(raw.type ?? raw.entryType ?? raw.itemType ?? 'article').toLowerCase(),
    abstract: cleanText(raw.abstract ?? ''),
    volume: cleanText(raw.volume ?? ''),
    pages: cleanText(raw.pages ?? raw.page ?? ''),
    references: normalizeReferenceList(
      raw.references ?? raw.refs ?? raw.cites ?? raw.citations ?? raw.citedReferences
    )
  };
}

function referenceKey(reference) {
  if (reference && typeof reference === 'object') {
    return cleanText(reference.id ?? reference.key ?? reference.doi ?? reference.title ?? '');
  }
  return cleanText(reference);
}

function buildAliasMap(entries) {
  const aliases = new Map();
  const add = (value, id) => {
    const key = normalizeDoi(value);
    if (key && !aliases.has(key)) aliases.set(key, id);
  };

  for (const entry of entries) {
    add(entry.id, entry.id);
    add(entry.key, entry.id);
    add(entry.doi, entry.id);
    add(entry.title, entry.id);
    add(normalizeTitle(entry.title), entry.id);
  }
  return aliases;
}

export function edgesFromReferences(entries) {
  const aliases = buildAliasMap(entries);
  const edges = [];
  const unresolved = [];
  const seen = new Set();

  for (const entry of entries) {
    for (const reference of entry.references ?? []) {
      const rawReference = referenceKey(reference);
      const targetId =
        aliases.get(normalizeDoi(rawReference)) ??
        (typeof reference === 'object'
          ? aliases.get(normalizeTitle(reference.title ?? ''))
          : aliases.get(normalizeTitle(rawReference)));

      if (!targetId) {
        if (rawReference) unresolved.push({ from: entry.id, reference: rawReference });
        continue;
      }
      if (targetId === entry.id) continue;
      const key = `${entry.id}\u0000${targetId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        id: `edge-${edges.length + 1}`,
        fromEntryId: entry.id,
        toEntryId: targetId,
        reference: rawReference
      });
    }
  }
  return { edges, unresolved };
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function nodeFromEntries(nodeId, groupEntries, merge = null) {
  const primary = groupEntries[0];
  const years = unique(groupEntries.map((entry) => entry.year)).sort();
  const authors = unique(groupEntries.flatMap((entry) => entry.authors));
  const venue = unique(groupEntries.map((entry) => entry.venue))[0] ?? '';
  return {
    id: nodeId,
    mergeId: merge?.id ?? null,
    entryIds: groupEntries.map((entry) => entry.id),
    entries: groupEntries,
    title: merge?.label || primary?.title || '未命名文献',
    primaryTitle: primary?.title || '未命名文献',
    authors,
    authorText: authors.length > 1 ? `${authors[0]} 等` : authors[0] ?? '佚名',
    year: years.length > 1 ? years.join(' / ') : years[0] ?? '年份未知',
    venue,
    doi: unique(groupEntries.map((entry) => entry.doi))[0] ?? '',
    type: primary?.type ?? 'article',
    abstract: primary?.abstract ?? '',
    isMerged: groupEntries.length > 1,
    rawCount: groupEntries.length,
    createdAt: merge?.createdAt ?? null,
    searchText: [
      ...groupEntries.flatMap((entry) => [
        entry.title,
        entry.authorText,
        entry.year,
        entry.venue,
        entry.doi,
        entry.key
      ]),
      merge?.label
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  };
}

export function buildNetwork(entries = [], sourceEdges = [], merges = []) {
  const validEntries = entries.filter((entry) => entry && entry.id);
  const entryMap = new Map(validEntries.map((entry) => [entry.id, entry]));
  const assigned = new Map();
  const activeMerges = [];
  const nodes = [];

  const sortedMerges = [...merges].sort((left, right) => {
    return String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? ''));
  });

  for (const merge of sortedMerges) {
    const mergeEntries = (merge.entryIds ?? [])
      .map((id) => entryMap.get(id))
      .filter((entry) => entry && !assigned.has(entry.id));
    if (mergeEntries.length < 2) continue;
    const node = nodeFromEntries(`merge:${merge.id}`, mergeEntries, merge);
    for (const entry of mergeEntries) assigned.set(entry.id, node);
    nodes.push(node);
    activeMerges.push(merge);
  }

  for (const entry of validEntries) {
    if (assigned.has(entry.id)) continue;
    const node = nodeFromEntries(`entry:${entry.id}`, [entry]);
    assigned.set(entry.id, node);
    nodes.push(node);
  }

  const collator = new Intl.Collator('zh-CN');
  nodes.sort((left, right) => collator.compare(left.title, right.title));
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const edgeMap = new Map();

  for (const sourceEdge of sourceEdges) {
    const from = assigned.get(sourceEdge.fromEntryId);
    const to = assigned.get(sourceEdge.toEntryId);
    if (!from || !to || from.id === to.id) continue;
    const key = `${from.id}\u0000${to.id}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        id: `visible-${edgeMap.size + 1}`,
        from: from.id,
        to: to.id,
        references: []
      });
    }
    edgeMap.get(key).references.push(sourceEdge);
  }

  const edges = [...edgeMap.values()].map((edge) => ({
    ...edge,
    count: edge.references.length
  }));

  for (const node of nodes) {
    node.inDegree = 0;
    node.outDegree = 0;
  }
  for (const edge of edges) {
    nodeMap.get(edge.from).outDegree += 1;
    nodeMap.get(edge.to).inDegree += 1;
  }
  for (const node of nodes) {
    node.degree = node.inDegree + node.outDegree;
    node.uncited = node.inDegree === 0;
  }

  const adjacency = new Map(nodes.map((node) => [node.id, new Set()]));
  for (const edge of edges) {
    adjacency.get(edge.from)?.add(edge.to);
    adjacency.get(edge.to)?.add(edge.from);
  }

  const visited = new Set();
  const clusters = [];
  for (const start of nodes) {
    if (visited.has(start.id)) continue;
    const queue = [start.id];
    const nodeIds = [];
    visited.add(start.id);
    while (queue.length) {
      const id = queue.shift();
      nodeIds.push(id);
      for (const neighbor of adjacency.get(id) ?? []) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
    clusters.push({
      id: `cluster-${clusters.length + 1}`,
      index: clusters.length,
      nodeIds,
      edgeIds: [],
      size: nodeIds.length,
      isolated: nodeIds.length === 1
    });
  }

  const clusterMap = new Map();
  for (const cluster of clusters) {
    for (const id of cluster.nodeIds) {
      clusterMap.set(id, cluster);
      nodeMap.get(id).clusterId = cluster.id;
    }
  }
  for (const edge of edges) {
    clusterMap.get(edge.from)?.edgeIds.push(edge.id);
  }
  for (const cluster of clusters) {
    cluster.uncitedCount = cluster.nodeIds.filter((id) => nodeMap.get(id).uncited).length;
    cluster.edgeCount = cluster.edgeIds.length;
  }

  const uncitedNodes = nodes.filter((node) => node.uncited);
  const connectedClusters = clusters.filter((cluster) => !cluster.isolated);
  return {
    entries: validEntries,
    sourceEdges,
    merges: activeMerges,
    nodes,
    nodeMap,
    edges,
    clusters,
    connectedClusters,
    uncitedNodes,
    metrics: {
      entryCount: validEntries.length,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      citationCount: edges.reduce((total, edge) => total + edge.count, 0),
      clusterCount: connectedClusters.length,
      uncitedCount: uncitedNodes.length,
      mergedCount: nodes.filter((node) => node.isMerged).length
    }
  };
}

function currentGroupKey(entryId, merges) {
  const owner = merges.find((merge) => (merge.entryIds ?? []).includes(entryId));
  return owner ? `merge:${owner.id}` : `entry:${entryId}`;
}

export function findDuplicateGroups(entries = [], merges = []) {
  const candidates = new Map();
  const seenSignatures = new Set();

  const addCandidate = (key, reason, confidence, members) => {
    const uniqueMembers = [...new Map(members.map((entry) => [entry.id, entry])).values()];
    if (uniqueMembers.length < 2) return;
    const currentGroups = new Set(uniqueMembers.map((entry) => currentGroupKey(entry.id, merges)));
    if (currentGroups.size < 2) return;
    const signature = uniqueMembers.map((entry) => entry.id).sort().join('|');
    if (seenSignatures.has(signature)) return;
    seenSignatures.add(signature);
    candidates.set(`${key}:${signature}`, {
      id: `duplicate-${candidates.size + 1}`,
      key,
      reason,
      confidence,
      entryIds: uniqueMembers.map((entry) => entry.id),
      entries: uniqueMembers,
      title: uniqueMembers[0].title,
      year: uniqueMembers[0].year
    });
  };

  const byDoi = new Map();
  const byTitle = new Map();
  const byFuzzyTitle = new Map();

  for (const entry of entries) {
    const doi = normalizeDoi(entry.doi);
    if (doi.length > 4) {
      if (!byDoi.has(doi)) byDoi.set(doi, []);
      byDoi.get(doi).push(entry);
    }

    const title = normalizeTitle(entry.title);
    if (title.length < 8) continue;
    const titleKey = `${title}:${entry.year}`;
    if (!byTitle.has(titleKey)) byTitle.set(titleKey, []);
    byTitle.get(titleKey).push(entry);

    const fuzzyKey = `${titleTokens(entry.title).sort().join(' ')}:${entry.year}`;
    if (!byFuzzyTitle.has(fuzzyKey)) byFuzzyTitle.set(fuzzyKey, []);
    byFuzzyTitle.get(fuzzyKey).push(entry);
  }

  for (const members of byDoi.values()) {
    addCandidate('doi', 'DOI 完全一致', 0.99, members);
  }
  for (const members of byTitle.values()) {
    addCandidate('title', '标题与年份一致', 0.92, members);
  }
  for (const members of byFuzzyTitle.values()) {
    addCandidate('fuzzy', '标题高度相似', 0.78, members);
  }

  return [...candidates.values()].sort((left, right) => {
    return right.confidence - left.confidence || right.entries.length - left.entries.length;
  });
}

function makeMergeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `merge-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function mergeSelectedNodes(merges, network, nodeIds, options = {}) {
  const selectedNodes = [...new Set(nodeIds)]
    .map((id) => network.nodeMap.get(id))
    .filter(Boolean);
  if (selectedNodes.length < 2) return merges;

  const entryIds = [...new Set(selectedNodes.flatMap((node) => node.entryIds))];
  const removedMergeIds = new Set(
    selectedNodes.map((node) => node.mergeId).filter(Boolean)
  );
  const nextMerges = merges.filter((merge) => !removedMergeIds.has(merge.id));
  const now = options.now ?? new Date().toISOString();
  nextMerges.push({
    id: makeMergeId(),
    entryIds,
    label: options.label || selectedNodes[0].title,
    createdAt: now,
    origin: options.origin ?? 'manual',
    note: options.note ?? ''
  });
  return nextMerges;
}

export function mergeDuplicateGroup(merges, network, duplicate, now = new Date().toISOString()) {
  const nodeIds = [
    ...new Set(
      duplicate.entryIds
        .map((entryId) =>
          [...network.nodeMap.values()].find((node) => node.entryIds.includes(entryId))
        )
        .filter(Boolean)
        .map((node) => node.id)
    )
  ];
  return mergeSelectedNodes(merges, network, nodeIds, {
    now,
    origin: 'duplicate',
    note: duplicate.reason,
    label: duplicate.title
  });
}

export function splitMergedNode(merges, node) {
  if (!node?.mergeId) return merges;
  return merges.filter((merge) => merge.id !== node.mergeId);
}

export function analysisSnapshot(network) {
  return {
    generatedAt: new Date().toISOString(),
    entryCount: network.metrics.entryCount,
    nodeCount: network.metrics.nodeCount,
    edgeCount: network.metrics.edgeCount,
    citationCount: network.metrics.citationCount,
    clusterCount: network.metrics.clusterCount,
    uncitedCount: network.metrics.uncitedCount,
    mergedCount: network.metrics.mergedCount,
    uncitedNodeIds: network.uncitedNodes.map((node) => node.id),
    clusters: network.clusters.map((cluster) => ({
      id: cluster.id,
      nodeIds: cluster.nodeIds,
      edgeCount: cluster.edgeCount,
      size: cluster.size
    }))
  };
}
