(function (root) {
  'use strict';
  root.TDG = root.TDG || {};
  const TDG = root.TDG;
  const util = TDG.util;

  /**
   * Resolve token values for a theme.
   * Effective value = theme override when present, else the token base value.
   * Structured refs {ref:'id'} and embedded templates '{id}' are expanded
   * recursively. Cycles / missing targets produce structured errors.
   */
  TDG.resolver = {
    tokenMap(data) {
      const map = new Map();
      for (const token of data.tokens) map.set(token.id, token);
      return map;
    },

    effectiveValue(data, tokenId, themeId) {
      const token = data.tokens.find((t) => t.id === tokenId);
      if (!token) return undefined;
      if (themeId) {
        const theme = data.themes.find((t) => t.id === themeId);
        if (theme && Object.prototype.hasOwnProperty.call(theme.overrides || {}, tokenId)) {
          return theme.overrides[tokenId];
        }
      }
      return token.value;
    },

    resolve(data, id, themeId) {
      const byId = TDG.resolver.tokenMap(data);
      const path = [];

      function errorResult(code, extra) {
        return {
          ok: false, id, final: null, kind: 'error',
          chain: path.slice(), parts: [],
          error: Object.assign({ code }, extra || {})
        };
      }

      function walk(currentId) {
        const token = byId.get(currentId);
        if (!token) {
          return errorResult('missing-token', { refId: currentId });
        }
        const cycleAt = path.indexOf(currentId);
        if (cycleAt !== -1) {
          const cycleNodes = path.slice(cycleAt);
          return errorResult('cycle', { cycle: cycleNodes.concat(currentId), cycleNodes });
        }
        path.push(currentId);

        const raw = TDG.resolver.effectiveValue(data, currentId, themeId);
        let result;

        if (util.isRefValue(raw)) {
          const sub = walk(raw.ref);
          if (!sub.ok) {
            result = errorResult(sub.error.code, sub.error);
          } else {
            result = {
              ok: true, id: currentId, final: sub.final, kind: sub.kind,
              chain: sub.chain && sub.chain.length ? sub.chain : path.slice(),
              parts: [{ id: raw.ref, resolved: sub.final, raw: '{' + raw.ref + '}', structured: true }],
              error: null
            };
          }
        } else if (typeof raw === 'string') {
          const refs = util.extractRefs(raw);
          if (refs.length === 0) {
            result = {
              ok: true, id: currentId, final: raw, kind: util.classifyLiteral(raw),
              chain: path.slice(), parts: [], error: null
            };
          } else {
            let substituted = raw;
            const parts = [];
            let failed = null;
            for (const occ of refs) {
              const sub = walk(occ.id);
              if (!sub.ok) { failed = sub.error; break; }
              substituted = substituted.split(occ.raw).join(sub.final);
              parts.push({ id: occ.id, resolved: sub.final, raw: occ.raw });
            }
            result = failed
              ? errorResult(failed.code, failed)
              : { ok: true, id: currentId, final: substituted, kind: util.classifyLiteral(substituted), chain: path.slice().concat(parts.map((p) => p.id)), parts, error: null };
          }
        } else if (typeof raw === 'number') {
          result = { ok: true, id: currentId, final: String(raw), kind: 'number', chain: path.slice(), parts: [], error: null };
        } else {
          result = errorResult('empty-value', { message: '令牌没有可用值' });
        }

        path.pop();
        return result;
      }

      return walk(id);
    },

    resolveAll(data, themeId) {
      const map = new Map();
      for (const token of data.tokens) map.set(token.id, TDG.resolver.resolve(data, token.id, themeId));
      return map;
    },

    /** Semantic domain from the BASE chain (theme independent). */
    baseDomain(data, id) {
      const token = data.tokens.find((t) => t.id === id);
      if (!token) return 'unknown';
      const res = TDG.resolver.resolve(data, id, null);
      if (!res.ok) return token.category;
      const byId = TDG.resolver.tokenMap(data);
      for (let i = res.chain.length - 1; i >= 0; i--) {
        const terminal = byId.get(res.chain[i]);
        if (terminal && terminal.category !== 'alias') return terminal.category;
      }
      if (res.kind === 'color') return 'color';
      if (res.kind === 'length') return 'spacing';
      return 'font';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
