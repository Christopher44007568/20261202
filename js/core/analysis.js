(function (root) {
  'use strict';
  root.TDG = root.TDG || {};
  const TDG = root.TDG;
  const util = TDG.util;

  function edgeKey(from, to) { return from + '->' + to; }

  /** Build the single topology graph from base values + every theme override. */
  function buildGraph(data) {
    const byId = TDG.resolver.tokenMap(data);
    const nodes = new Map();
    for (const token of data.tokens) {
      nodes.set(token.id, { id: token.id, category: token.category, missing: false, token });
    }

    const edgeMap = new Map();
    const occurrences = [];
    const indegree = new Map();
    const outdegree = new Map();

    function addOccurrence(sourceId, value, scope) {
      const occs = util.extractRefs(value);
      occs.forEach((occ, i) => {
        const record = {
          key: scope + '::' + sourceId + '::' + i,
          from: sourceId, to: occ.id, scope,
          structured: occ.structured, start: occ.start, end: occ.end,
          raw: occ.raw, occIndex: i
        };
        occurrences.push(record);
        if (!nodes.has(occ.id)) {
          nodes.set(occ.id, { id: occ.id, category: null, missing: true, token: null });
        }
        const key = edgeKey(sourceId, occ.id);
        let edge = edgeMap.get(key);
        if (!edge) {
          edge = { key, from: sourceId, to: occ.id, scopes: [] };
          edgeMap.set(key, edge);
          indegree.set(occ.id, (indegree.get(occ.id) || 0) + 1);
          outdegree.set(sourceId, (outdegree.get(sourceId) || 0) + 1);
        }
        if (!edge.scopes.some((s) => s.scope === scope)) edge.scopes.push({ scope, index: i });
      });
    }

    for (const token of data.tokens) addOccurrence(token.id, token.value, 'base');
    for (const theme of data.themes) {
      const overrides = theme.overrides || {};
      for (const [tokenId, value] of Object.entries(overrides)) {
        if (!nodes.has(tokenId) && byId.has(tokenId) === false) {
          nodes.set(tokenId, { id: tokenId, category: null, missing: true, token: null });
        }
        addOccurrence(tokenId, value, theme.id);
      }
    }

    return {
      nodes,
      edges: Array.from(edgeMap.values()),
      occurrences,
      indegree,
      outdegree,
      edgeKey
    };
  }

  /** Find elementary cycles via restricted DFS over cyclic SCCs. */
  function findCycles(graph) {
    const adj = new Map();
    for (const node of graph.nodes.keys()) adj.set(node, []);
    for (const edge of graph.edges) {
      if (!adj.has(edge.from)) adj.set(edge.from, []);
      adj.get(edge.from).push(edge.to);
    }

    // Tarjan SCC
    let index = 0;
    const indices = new Map();
    const low = new Map();
    const onStack = new Set();
    const stack = [];
    const sccs = [];

    function strongConnect(v) {
      indices.set(v, index); low.set(v, index); index++;
      stack.push(v); onStack.add(v);
      for (const w of adj.get(v) || []) {
        if (!indices.has(w)) {
          strongConnect(w);
          low.set(v, Math.min(low.get(v), low.get(w)));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), indices.get(w)));
        }
      }
      if (low.get(v) === indices.get(v)) {
        const comp = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
        sccs.push(comp);
      }
    }
    for (const v of adj.keys()) if (!indices.has(v)) strongConnect(v);

    const cyclicNodeIds = new Set();
    const cycleEdgeKeys = new Set();
    const cycles = [];

    for (const comp of sccs) {
      const compSet = new Set(comp);
      const hasSelfLoop = comp.length === 1 && (adj.get(comp[0]) || []).includes(comp[0]);
      if (comp.length < 2 && !hasSelfLoop) continue;
      comp.forEach((n) => cyclicNodeIds.add(n));

      const ordered = comp.slice().sort();
      const seenCycleKeys = new Set();
      for (const start of ordered) {
        const path = [start];
        const visited = new Set([start]);
        const dfs = (u) => {
          for (const v of adj.get(u) || []) {
            if (!compSet.has(v)) continue;
            if (v === start && path.length >= 1) {
              const nodes = path.slice();
              const ck = nodes.concat(start).join('->');
              if (!seenCycleKeys.has(ck)) {
                seenCycleKeys.add(ck);
                cycles.push({ nodes, edges: nodes.map((n, i) => edgeKey(n, nodes[i + 1] || start)), length: nodes.length });
                nodes.forEach((n, i) => cycleEdgeKeys.add(edgeKey(n, nodes[i + 1] || start)));
              }
            } else if (!visited.has(v) && v >= start) {
              visited.add(v); path.push(v);
              dfs(v);
              path.pop(); visited.delete(v);
            }
          }
        };
        dfs(start);
      }
      // Mark all internal edges of cyclic SCCs as cycle-related for highlighting.
      for (const edge of graph.edges) {
        if (compSet.has(edge.from) && compSet.has(edge.to)) cycleEdgeKeys.add(edge.key);
      }
    }

    return { cycles, cyclicNodeIds: Array.from(cyclicNodeIds), cycleEdgeKeys };
  }

  function findUnused(data, graph) {
    const externallyUsed = new Set((data.usages || []).map((u) => u.token));
    return data.tokens
      .filter((t) => !(graph.indegree.get(t.id) || 0) && !externallyUsed.has(t.id))
      .map((t) => t.id);
  }

  function findBrokenRefs(graph) {
    return graph.occurrences.filter((o) => graph.nodes.get(o.to) && graph.nodes.get(o.to).missing);
  }

  function broadKind(kind) {
    if (kind === 'color') return 'color';
    if (kind === 'length') return 'spacing';
    if (kind === 'number' || kind === 'weight') return 'number';
    if (kind === 'text') return 'font';
    return 'error';
  }

  function compatibleKinds(token, domain) {
    if (token.category === 'color') return ['color'];
    if (token.category === 'spacing') return ['length'];
    if (token.category === 'font') return ['length', 'number', 'text', 'weight'];
    if (domain === 'color') return ['color'];
    if (domain === 'spacing') return ['length'];
    if (domain === 'font') return ['length', 'number', 'text', 'weight'];
    return ['color', 'length', 'number', 'text', 'weight'];
  }

  /** Cross-theme override conflict analysis. */
  function findConflicts(data, resolutions) {
    const byId = TDG.resolver.tokenMap(data);
    const groups = new Map();

    function group(tokenId) {
      if (!groups.has(tokenId)) {
        groups.set(tokenId, { tokenId, items: [], themeSnapshot: {} });
      }
      return groups.get(tokenId);
    }

    for (const theme of data.themes) {
      const resMap = resolutions[theme.id] || new Map();
      for (const [tokenId, override] of Object.entries(theme.overrides || {})) {
        const token = byId.get(tokenId);
        const g = group(tokenId);
        const res = resMap.get(tokenId);
        g.themeSnapshot[theme.id] = res
          ? { ok: res.ok, final: res.final, kind: res.kind, error: res.error ? res.error.code : null }
          : { ok: false, final: null, kind: 'error', error: 'no-resolution' };

        if (!token) {
          g.items.push({ code: 'unknown-token', themeId: theme.id, message: '主题覆盖了数据中不存在的令牌「' + tokenId + '」' });
          continue;
        }
        for (const occ of util.extractRefs(override)) {
          if (!byId.has(occ.id)) {
            g.items.push({
              code: 'broken-ref', themeId: theme.id, refId: occ.id,
              message: theme.label + ' 主题的覆盖引用了不存在的令牌「' + occ.id + '」'
            });
          }
        }
        if (res && !res.ok) {
          if (res.error && res.error.code === 'cycle') {
            g.items.push({ code: 'cycle', themeId: theme.id, message: theme.label + ' 主题下该令牌处于循环引用中，无法解析' });
          }
          continue;
        }
        const domain = TDG.resolver.baseDomain(data, tokenId);
        const allowed = compatibleKinds(token, domain);
        if (res && res.ok && !allowed.includes(res.kind)) {
          g.items.push({
            code: 'type-mismatch', themeId: theme.id, actualKind: res.kind, expected: allowed,
            message: theme.label + ' 主题把「' + tokenId + '」解析为 ' + res.kind +
              '（' + (res.final || '') + '），与该令牌的 ' + token.category + ' 类型域不兼容'
          });
        }
      }
    }

    // Aggregate cross-theme type-domain divergence for every token.
    for (const token of data.tokens) {
      const kinds = {};
      const broadSet = new Set();
      for (const theme of data.themes) {
        const res = (resolutions[theme.id] || new Map()).get(token.id);
        const kind = res && res.ok ? res.kind : 'error';
        kinds[theme.id] = kind;
        const broad = broadKind(kind);
        if (broad !== 'error') broadSet.add(broad);
      }
      if (broadSet.size > 1) {
        const g = group(token.id);
        g.themeSnapshot = g.themeSnapshot || {};
        for (const theme of data.themes) {
          if (!g.themeSnapshot[theme.id]) {
            const res = (resolutions[theme.id] || new Map()).get(token.id);
            g.themeSnapshot[theme.id] = res
              ? { ok: res.ok, final: res.final, kind: res.kind, error: res.error ? res.error.code : null }
              : { ok: false, final: null, kind: 'error', error: 'no-resolution' };
          }
        }
        g.items.push({
          code: 'divergence', themeId: null, kinds,
          message: '同一令牌在不同主题下落入不同的值类型域：' +
            data.themes.map((th) => th.label + '=' + broadKind(kinds[th.id])).join('，')
        });
      }
    }

    return Array.from(groups.values()).filter((g) => g.items.length > 0);
  }

  function analyze(data) {
    const graph = TDG.analysis.buildGraph(data);
    const cycleInfo = TDG.analysis.findCycles(graph);
    const unused = TDG.analysis.findUnused(data, graph);
    const brokenRefs = TDG.analysis.findBrokenRefs(graph);
    const resolutions = {};
    for (const theme of data.themes) resolutions[theme.id] = TDG.resolver.resolveAll(data, theme.id);
    const conflicts = TDG.analysis.findConflicts(data, resolutions);

    const conflictTokenIds = new Set(conflicts.map((c) => c.tokenId));
    return {
      graph, cycleInfo, unused, brokenRefs, conflicts, resolutions,
      conflictTokenIds,
      counts: {
        tokens: data.tokens.length,
        nodes: graph.nodes.size,
        edges: graph.edges.length,
        cycles: cycleInfo.cycles.length,
        cycleNodes: cycleInfo.cyclicNodeIds.length,
        unused: unused.length,
        broken: brokenRefs.length,
        conflicts: conflicts.length
      }
    };
  }

  TDG.analysis = {
    edgeKey, buildGraph, findCycles, findUnused, findBrokenRefs,
    findConflicts, analyze, broadKind, compatibleKinds
  };
})(typeof window !== 'undefined' ? window : globalThis);
