(function (root) {
  'use strict';
  root.TDG = root.TDG || {};
  const TDG = root.TDG;
  const util = TDG.util;

  /**
   * Central observable state. Holds the mutable token dataset plus UI state.
   * Analysis + per-theme resolutions are recomputed after every data mutation;
   * theme switches only recompute resolutions (the graph topology is fixed).
   */
  function createStore(seedData) {
    const seed = util.clone(seedData);
    const state = {
      data: util.clone(seedData),
      themeId: seed.themes[0] ? seed.themes[0].id : 'light',
      selectedId: null,
      query: '',
      categoryFilter: 'all',
      rightTab: 'detail',
      highlightKey: null,
      dismissedBroken: new Set()
    };

    let analysis = TDG.analysis.analyze(state.data);
    const listeners = new Set();

    function emit(event) {
      const payload = Object.assign({ kind: 'data' }, event || {});
      listeners.forEach((fn) => { try { fn(payload); } catch (err) { console.error('store listener error', err); } });
    }

    function recompute(event) {
      analysis = TDG.analysis.analyze(state.data);
      emit(event || { kind: 'data' });
    }

    const store = {
      state,
      seed,

      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      getAnalysis() { return analysis; },
      getResolutions(themeId) { return analysis.resolutions[themeId || state.themeId]; },

      setTheme(themeId) {
        if (!state.data.themes.some((t) => t.id === themeId) || themeId === state.themeId) return;
        state.themeId = themeId;
        emit({ kind: 'theme' });
      },

      select(id) {
        if (state.selectedId === id) return;
        state.selectedId = id;
        emit({ kind: 'select' });
      },

      setQuery(query) { state.query = query; emit({ kind: 'ui' }); },
      setCategoryFilter(category) { state.categoryFilter = category; emit({ kind: 'ui' }); },
      setRightTab(tab) { state.rightTab = tab; emit({ kind: 'tabs' }); },
      highlightIssue(key) {
        state.highlightKey = key;
        state.rightTab = 'issues';
        emit({ kind: 'focus-issue', key });
      },
      dismissBroken(key) { state.dismissedBroken.add(key); emit({ kind: 'issues' }); },

      /**
       * Rename a token and rewrite EVERY reference to it:
       *  - structured refs { ref: old } in token values
       *  - embedded {old} templates
       *  - theme override values AND override map keys
       * Returns a sync report. Throws Error on invalid / colliding ids.
       */
      renameToken(oldId, newIdRaw) {
        const newId = String(newIdRaw || '').trim();
        const idError = util.validateTokenId(newId);
        if (idError) throw new Error(idError);
        if (newId === oldId) throw new Error('新 ID 与当前 ID 相同');
        if (!state.data.tokens.some((t) => t.id === oldId)) throw new Error('待重命名的令牌不存在：' + oldId);
        if (state.data.tokens.some((t) => t.id === newId)) throw new Error('令牌 ID「' + newId + '」已存在，请换一个');

        const report = { oldId, newId, baseRefs: 0, embeddedRefs: 0, overrideRefs: 0, overrideKeys: 0, usages: 0, total: 0 };
        const oldPlaceholder = '{' + oldId + '}';
        const newPlaceholder = '{' + newId + '}';

        function rewriteValue(value, scope) {
          if (util.isRefValue(value) && value.ref === oldId) {
            value.ref = newId;
            if (scope === 'base') report.baseRefs++; else report.overrideRefs++;
            report.total++;
          } else if (typeof value === 'string' && value.includes(oldPlaceholder)) {
            const count = value.split(oldPlaceholder).length - 1;
            // Distinguish structured-style single placeholder vs embedded template.
            const embedded = !(value.trim() === oldPlaceholder);
            for (let i = 0; i < count; i++) {
              if (embedded) report.embeddedRefs++;
              else report.baseRefs++;
              report.total++;
            }
            return value.split(oldPlaceholder).join(newPlaceholder);
          }
          return value;
        }

        for (const token of state.data.tokens) {
          if (typeof token.value === 'string') token.value = rewriteValue(token.value, 'base');
          else if (util.isRefValue(token.value)) rewriteValue(token.value, 'base');
        }

        for (const theme of state.data.themes) {
          const overrides = theme.overrides || (theme.overrides = {});
          if (Object.prototype.hasOwnProperty.call(overrides, oldId)) {
            overrides[newId] = overrides[oldId];
            delete overrides[oldId];
            report.overrideKeys++;
          }
          for (const [key, value] of Object.entries(overrides)) {
            if (util.isRefValue(value)) rewriteValue(value, theme.id);
            else if (typeof value === 'string') overrides[key] = rewriteValue(value, theme.id);
          }
        }

        const token = state.data.tokens.find((t) => t.id === oldId);
        token.id = newId;
        if (state.selectedId === oldId) state.selectedId = newId;
        state.dismissedBroken.clear();

        // Sync static consumer references (usage records + CSS var snippets).
        const oldVar = util.toCssVar(oldId);
        const newVar = util.toCssVar(newId);
        for (const usage of state.data.usages || []) {
          if (usage.token === oldId) { usage.token = newId; report.usages++; }
          if (typeof usage.snippet === 'string' && usage.snippet.includes(oldVar)) {
            usage.snippet = usage.snippet.split(oldVar).join(newVar);
          }
        }

        recompute({ kind: 'rename', rename: { oldId, newId }, report });
        return report;
      },

      /**
       * Fix a broken reference occurrence.
       * action 'relink' + targetId rewrites the dangling ref;
       * action 'remove' drops an embedded placeholder (structured refs must relink).
       */
      fixBrokenRef(occ, action, targetId) {
        const scope = occ.scope;
        let ownerValue;
        if (scope === 'base') {
          const token = state.data.tokens.find((t) => t.id === occ.from);
          if (!token) throw new Error('引用来源令牌不存在');
          ownerValue = token.value;
        } else {
          const theme = state.data.themes.find((t) => t.id === scope);
          if (!theme || !theme.overrides || !Object.prototype.hasOwnProperty.call(theme.overrides, occ.from)) {
            throw new Error('找不到该引用所在的主题覆盖');
          }
          ownerValue = theme.overrides[occ.from];
        }

        if (action === 'relink') {
          if (!targetId || !state.data.tokens.some((t) => t.id === targetId)) {
            throw new Error('请选择一个有效的目标令牌');
          }
          if (util.isRefValue(ownerValue)) {
            ownerValue.ref = targetId;
          } else if (typeof ownerValue === 'string') {
            const bad = occ.raw;
            if (!ownerValue.includes(bad)) throw new Error('引用内容已变化，请刷新后重试');
            const replacement = '{' + targetId + '}';
            const before = ownerValue.slice(0, occ.start);
            const after = ownerValue.slice(occ.end);
            let next = before + replacement + after;
            if (occ.start === 0 && occ.end === ownerValue.length) {
              next = targetId;
            }
            TDG.store._writeOwnerValue(scope, occ.from, next);
          }
        } else if (action === 'remove') {
          if (util.isRefValue(ownerValue)) throw new Error('结构化引用请使用「重新指向」修复');
          if (typeof ownerValue !== 'string') throw new Error('该引用无法移除');
          let next = ownerValue.replace(occ.raw, ' ').replace(/\s*\/\s*/g, ' / ').replace(/\s{2,}/g, ' ').trim();
          TDG.store._writeOwnerValue(scope, occ.from, next);
        } else {
          throw new Error('未知修复动作：' + action);
        }

        state.dismissedBroken.delete(occ.key);
        recompute({ kind: 'fix', fix: { key: occ.key } });
      },

      _writeOwnerValue(scope, sourceId, value) {
        if (scope === 'base') {
          const token = state.data.tokens.find((t) => t.id === sourceId);
          token.value = value;
        } else {
          const theme = state.data.themes.find((t) => t.id === scope);
          theme.overrides[sourceId] = value;
        }
      },

      reset() {
        state.data = util.clone(seed);
        state.themeId = seed.themes[0].id;
        state.selectedId = null;
        state.query = '';
        state.categoryFilter = 'all';
        state.rightTab = 'detail';
        state.highlightKey = null;
        state.dismissedBroken = new Set();
        recompute({ kind: 'reset' });
      }
    };

    return store;
  }

  TDG.createStore = createStore;
  TDG.store = createStore(root.TDG_DATA);
})(typeof window !== 'undefined' ? window : globalThis);
