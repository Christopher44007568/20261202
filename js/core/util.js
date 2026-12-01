(function (root) {
  'use strict';
  root.TDG = root.TDG || {};

  const TDG = root.TDG;

  TDG.util = {
    clone(value) {
      if (typeof structuredClone === 'function') return structuredClone(value);
      return JSON.parse(JSON.stringify(value));
    },

    /** True when a value is a structured reference: { ref: 'id' } */
    isRefValue(value) {
      return !!value && typeof value === 'object' && typeof value.ref === 'string';
    },

    /**
     * Extract every reference occurrence from a token value.
     * Returns occurrences with stable locator info used by rename/fix rewrites.
     */
    extractRefs(value) {
      const occurrences = [];
      if (TDG.util.isRefValue(value)) {
        occurrences.push({
          id: value.ref,
          raw: '{' + value.ref + '}',
          structured: true,
          start: 0,
          end: value.ref.length,
          index: 0
        });
        return occurrences;
      }
      if (typeof value === 'string') {
        const re = /\{([^{}]+)\}/g;
        let match;
        let i = 0;
        while ((match = re.exec(value)) !== null) {
          const refId = match[1].trim();
          occurrences.push({
            id: refId,
            raw: match[0],
            structured: false,
            start: match.index,
            end: match.index + match[0].length,
            index: i++
          });
        }
      }
      return occurrences;
    },

    isColorString(value) {
      if (typeof value !== 'string') return false;
      const v = value.trim();
      return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ||
        /^(?:rgb|rgba|hsl|hsla)\(/i.test(v) ||
        /^(?:red|orange|yellow|green|blue|purple|pink|black|white|gray|grey|transparent|currentcolor)$/i.test(v);
    },

    isLengthString(value) {
      if (typeof value !== 'string') return false;
      return /^-?\d+(?:\.\d+)?(?:px|rem|em|ch|ex|vw|vh|vmin|vmax|%|pt|pc|in|cm|mm)?$/.test(value.trim());
    },

    /** Broad value kind used for override type compatibility checks. */
    classifyLiteral(value) {
      if (typeof value === 'number') return 'number';
      if (typeof value !== 'string') return 'unknown';
      const v = value.trim();
      if (v === '') return 'empty';
      if (TDG.util.isColorString(v)) return 'color';
      if (/^-?\d+(?:\.\d+)?$/.test(v)) return 'number';
      if (TDG.util.isLengthString(v)) return 'length';
      if (/^(?:bold|bolder|lighter|normal|regular|medium|thin|black)\b/i.test(v)) return 'weight';
      return 'text';
    },

    /** Token id -> CSS custom property name, e.g. color.blue.500 -> --color-blue-500 */
    toCssVar(id) {
      return '--' + String(id).replace(/\./g, '-').replace(/[^a-zA-Z0-9_-]/g, '-');
    },

    /** Validate a new dotted token id. Returns an error string or null. */
    validateTokenId(id) {
      if (typeof id !== 'string') return '令牌 ID 必须是字符串';
      const value = id.trim();
      if (!value) return '令牌 ID 不能为空';
      if (value.length > 64) return '令牌 ID 过长（最多 64 个字符）';
      if (/\s/.test(value)) return '令牌 ID 不能包含空格';
      if (value.includes('..') || value.startsWith('.') || value.endsWith('.')) {
        return '令牌 ID 不能以点号开头/结尾，也不能包含连续点号';
      }
      const segments = value.split('.');
      const segRe = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
      for (const seg of segments) {
        if (!segRe.test(seg)) return '每一段只能包含字母、数字与连字符，且以字母或数字开头/结尾';
      }
      return null;
    },

    escapeHtml(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    clamp(value, min, max) {
      return Math.min(max, Math.max(min, value));
    },

    /** Deterministic pseudo-random in [0,1) from a string id. */
    hash01(str) {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 0) % 10000) / 10000;
    },

    /** Truncate text for SVG labels with an approximate monospace width. */
    truncateMono(text, maxChars) {
      const s = String(text);
      if (s.length <= maxChars) return s;
      return s.slice(0, Math.max(1, maxChars - 1)) + '…';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
