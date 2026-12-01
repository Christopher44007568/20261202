(function (root) {
  'use strict';
  root.TDG = root.TDG || {};

  // Sample design-token dataset for the dependency graph explorer.
  // Value forms:
  //   literal        : '#3b82f6' | '16px' | 700 | 'Inter, sans-serif'
  //   structured ref : { ref: 'color.blue.500' }
  //   embedded refs  : '{font.family.sans} {font.size.base}'
  // Themes may override any token with the same value forms.
  // Deliberate issues are seeded so every detector has real input:
  //   - a 3-node cycle (semantic.loop.*)
  //   - unused legacy primitives
  //   - broken references (base + embedded + theme override)
  //   - cross-theme override type conflicts (contrast/dark)
  root.TDG_DATA = {
    meta: {
      name: 'Aurora Design Tokens',
      version: '1.0.0',
      description: '颜色、间距、字体与语义别名四层令牌，含 light / dark / high-contrast 三套主题'
    },
    categories: {
      color:   { label: '颜色',   en: 'Color',      hue: '#6366f1' },
      spacing: { label: '间距',   en: 'Spacing',     hue: '#0284c7' },
      font:    { label: '字体',   en: 'Typography',  hue: '#7c3aed' },
      alias:   { label: '别名',   en: 'Alias',      hue: '#d97706' }
    },
    tokens: [
      // ---------- color primitives ----------
      { id: 'color.white', category: 'color', value: '#ffffff', desc: '纯白' },
      { id: 'color.black', category: 'color', value: '#000000', desc: '纯黑' },
      { id: 'color.gray.50', category: 'color', value: '#f9fafb', desc: '极浅灰（背景）' },
      { id: 'color.gray.100', category: 'color', value: '#f3f4f6', desc: '浅灰' },
      { id: 'color.gray.200', category: 'color', value: '#e5e7eb', desc: '边框灰' },
      { id: 'color.gray.300', category: 'color', value: '#d1d5db', desc: '强边框灰' },
      { id: 'color.gray.400', category: 'color', value: '#9ca3af', desc: '次要文字灰' },
      { id: 'color.gray.500', category: 'color', value: '#6b7280', desc: '弱化文字灰' },
      { id: 'color.gray.700', category: 'color', value: '#374151', desc: '深灰（暂未使用）' },
      { id: 'color.gray.800', category: 'color', value: '#1f2937', desc: '深色边框' },
      { id: 'color.gray.900', category: 'color', value: '#111827', desc: '主文字 / 深色表面' },
      { id: 'color.gray.950', category: 'color', value: '#030712', desc: '近黑背景' },
      { id: 'color.blue.300', category: 'color', value: '#93c5fd', desc: '深蓝主题悬停' },
      { id: 'color.blue.400', category: 'color', value: '#60a5fa', desc: '深色主题主色' },
      { id: 'color.blue.500', category: 'color', value: '#3b82f6', desc: '焦点环 / 悬停' },
      { id: 'color.blue.600', category: 'color', value: '#2563eb', desc: '浅色主题主色' },
      { id: 'color.red.500', category: 'color', value: '#ef4444', desc: '危险色（深色）' },
      { id: 'color.red.600', category: 'color', value: '#dc2626', desc: '危险色（浅色）' },
      { id: 'color.green.500', category: 'color', value: '#22c55e', desc: '成功色' },
      { id: 'color.amber.500', category: 'color', value: '#f59e0b', desc: '警告色' },
      { id: 'color.purple.500', category: 'color', value: '#a855f7', desc: '紫色点缀（暂未使用）' },
      { id: 'color.tangerine.legacy', category: 'color', value: '#f97316', desc: '旧版橘色，已废弃但仍保留' },
      { id: 'color.mint.legacy', category: 'color', value: '#10b981', desc: '旧版薄荷绿，无任何引用' },

      // ---------- spacing / radius primitives ----------
      { id: 'space.1', category: 'spacing', value: '4px', desc: '0.25rem 极小间距（暂未使用）' },
      { id: 'space.2', category: 'spacing', value: '8px', desc: '0.5rem 小间距 / 紧凑间隙' },
      { id: 'space.3', category: 'spacing', value: '12px', desc: '0.75rem 间距（暂未使用）' },
      { id: 'space.4', category: 'spacing', value: '16px', desc: '1rem 基准间距 / 卡片内边距' },
      { id: 'space.5', category: 'spacing', value: '20px', desc: '1.25rem 栈间距' },
      { id: 'space.6', category: 'spacing', value: '24px', desc: '1.5rem 大间距' },
      { id: 'space.8', category: 'spacing', value: '32px', desc: '2rem 页面边距（浅色）' },
      { id: 'space.10', category: 'spacing', value: '40px', desc: '2.5rem 页面边距（深色）' },
      { id: 'space.12', category: 'spacing', value: '48px', desc: '3rem 页面边距（高对比）' },
      { id: 'radius.sm', category: 'spacing', value: '6px', desc: '小圆角（按钮）' },
      { id: 'radius.md', category: 'spacing', value: '10px', desc: '中圆角（卡片，浅色）' },
      { id: 'radius.lg', category: 'spacing', value: '16px', desc: '大圆角（卡片，深色）' },
      { id: 'radius.full', category: 'spacing', value: '9999px', desc: '胶囊圆角（暂未使用）' },
      { id: 'space.legacy.gutter', category: 'spacing', value: '7px', desc: '旧版栅格沟槽，尺度不再规范' },

      // ---------- typography primitives ----------
      { id: 'font.family.sans', category: 'font', value: "'Inter', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif", desc: '无衬线正文字体栈' },
      { id: 'font.family.serif', category: 'font', value: "'Georgia', 'Songti SC', serif", desc: '衬线字体栈（暂未使用）' },
      { id: 'font.family.mono', category: 'font', value: "'JetBrains Mono', 'SFMono-Regular', Consolas, monospace", desc: '等宽字体栈（暂未使用）' },
      { id: 'font.size.xs', category: 'font', value: '12px', desc: '辅助文字' },
      { id: 'font.size.sm', category: 'font', value: '14px', desc: '小号正文' },
      { id: 'font.size.base', category: 'font', value: '16px', desc: '基准字号' },
      { id: 'font.size.lg', category: 'font', value: '18px', desc: '大号正文（暂未使用）' },
      { id: 'font.size.xl', category: 'font', value: '20px', desc: '小标题（暂未使用）' },
      { id: 'font.size.2xl', category: 'font', value: '24px', desc: '二级标题' },
      { id: 'font.size.3xl', category: 'font', value: '30px', desc: '一级标题' },
      { id: 'font.weight.regular', category: 'font', value: 400, desc: '常规字重（暂未使用）' },
      { id: 'font.weight.medium', category: 'font', value: 500, desc: '中等字重' },
      { id: 'font.weight.bold', category: 'font', value: 700, desc: '粗体字重' },
      { id: 'font.line.tight', category: 'font', value: 1.25, desc: '紧凑行高（暂未使用）' },
      { id: 'font.line.normal', category: 'font', value: 1.6, desc: '正文行高' },
      { id: 'font.body', category: 'font', value: '{font.weight.regular} {font.size.base}/{font.line.normal} {font.family.sans}', desc: '正文复合令牌：字重 + 字号/行高 + 字体栈（合法 font 简写）' },
      { id: 'font.caption', category: 'font', value: '{font.weight.medium} {font.size.xs} {font.family.sans}', desc: '说明文字复合令牌' },
      { id: 'font.heading.h2', category: 'font', value: '{font.weight.bold} {font.size.2xl} {font.family.sans}', desc: '二级标题复合令牌' },
      { id: 'font.heading.h1', category: 'font', value: '{font.weight.bold} {font.size.3xl} {font.family.display}', desc: '一级标题复合令牌（引用了不存在的 display 字体）' },

      // ---------- semantic aliases: color ----------
      { id: 'semantic.color.bg', category: 'alias', value: { ref: 'color.gray.50' }, desc: '页面背景' },
      { id: 'semantic.color.surface', category: 'alias', value: { ref: 'color.white' }, desc: '卡片表面' },
      { id: 'semantic.color.text', category: 'alias', value: { ref: 'color.gray.900' }, desc: '主文本' },
      { id: 'semantic.color.text-muted', category: 'alias', value: { ref: 'color.gray.500' }, desc: '次要文本' },
      { id: 'semantic.color.border', category: 'alias', value: { ref: 'color.gray.200' }, desc: '分隔线 / 边框' },
      { id: 'semantic.color.primary', category: 'alias', value: { ref: 'color.blue.600' }, desc: '品牌主色（按钮 / 链接）' },
      { id: 'semantic.color.primary-hover', category: 'alias', value: { ref: 'color.blue.500' }, desc: '主色悬停态' },
      { id: 'semantic.color.danger', category: 'alias', value: { ref: 'color.red.600' }, desc: '危险 / 错误' },
      { id: 'semantic.color.success', category: 'alias', value: { ref: 'color.green.500' }, desc: '成功状态' },
      { id: 'semantic.color.warning', category: 'alias', value: { ref: 'color.amber.500' }, desc: '警告状态' },
      { id: 'semantic.color.focus-ring', category: 'alias', value: { ref: 'color.blue.500' }, desc: '键盘焦点环' },
      { id: 'semantic.color.ghost', category: 'alias', value: { ref: 'color.ghost.400' }, desc: '幽灵按钮色（目标令牌缺失）' },

      // ---------- semantic aliases: spacing / radius ----------
      { id: 'semantic.space.page-padding', category: 'alias', value: { ref: 'space.8' }, desc: '页面水平内边距' },
      { id: 'semantic.space.card-padding', category: 'alias', value: { ref: 'space.4' }, desc: '卡片内边距' },
      { id: 'semantic.space.gap-sm', category: 'alias', value: { ref: 'space.2' }, desc: '紧凑元素间隙' },
      { id: 'semantic.space.gap-md', category: 'alias', value: { ref: 'space.4' }, desc: '默认元素间隙' },
      { id: 'semantic.space.gap-lg', category: 'alias', value: { ref: 'space.6' }, desc: '宽松元素间隙' },
      { id: 'semantic.space.stack-gap', category: 'alias', value: { ref: 'space.5' }, desc: '垂直栈间距' },
      { id: 'semantic.radius.card', category: 'alias', value: { ref: 'radius.md' }, desc: '卡片圆角' },
      { id: 'semantic.radius.button', category: 'alias', value: { ref: 'radius.sm' }, desc: '按钮圆角' },

      // ---------- semantic aliases: typography ----------
      { id: 'semantic.font.body', category: 'alias', value: { ref: 'font.body' }, desc: '正文样式' },
      { id: 'semantic.font.h1', category: 'alias', value: { ref: 'font.heading.h1' }, desc: '一级标题样式（链路含断链）' },
      { id: 'semantic.font.h2', category: 'alias', value: { ref: 'font.heading.h2' }, desc: '二级标题样式' },
      { id: 'semantic.font.caption', category: 'alias', value: { ref: 'font.caption' }, desc: '说明文字样式' },

      // ---------- deliberately cyclic alias trio ----------
      { id: 'semantic.loop.alpha', category: 'alias', value: { ref: 'semantic.loop.beta' }, desc: '循环引用示例 A' },
      { id: 'semantic.loop.beta', category: 'alias', value: { ref: 'semantic.loop.gamma' }, desc: '循环引用示例 B' },
      { id: 'semantic.loop.gamma', category: 'alias', value: { ref: 'semantic.loop.alpha' }, desc: '循环引用示例 C' }
    ],

    // Theme overrides replace a token's base value for that theme only.
    // The graph topology is derived once from every definition (base + overrides);
    // switching theme never rebuilds or restructures the graph.
    themes: [
      {
        id: 'light', label: '浅色', icon: 'sun', base: true,
        overrides: {}
      },
      {
        id: 'dark', label: '深色', icon: 'moon',
        overrides: {
          'semantic.color.bg': { ref: 'color.gray.950' },
          'semantic.color.surface': { ref: 'color.gray.900' },
          'semantic.color.text': { ref: 'color.gray.100' },
          'semantic.color.text-muted': { ref: 'color.gray.400' },
          'semantic.color.border': { ref: 'color.gray.800' },
          'semantic.color.primary': { ref: 'color.blue.400' },
          'semantic.color.primary-hover': { ref: 'color.blue.300' },
          'semantic.color.danger': { ref: 'color.red.500' },
          'semantic.color.success': { ref: 'color.green.500' },
          'semantic.color.warning': { ref: 'color.amber.500' },
          'semantic.color.focus-ring': { ref: 'color.blue.400' },
          'semantic.space.page-padding': { ref: 'space.10' },
          'semantic.space.card-padding': { ref: 'space.6' },
          'semantic.radius.card': { ref: 'radius.lg' },
          // CONFLICT: a spacing token is overridden with a color-domain alias.
          'semantic.space.stack-gap': { ref: 'semantic.color.danger' }
        }
      },
      {
        id: 'contrast', label: '高对比', icon: 'contrast',
        overrides: {
          'semantic.color.bg': { ref: 'color.black' },
          'semantic.color.surface': { ref: 'color.black' },
          'semantic.color.text': { ref: 'color.white' },
          'semantic.color.text-muted': { ref: 'color.gray.200' },
          'semantic.color.border': { ref: 'color.gray.300' },
          'semantic.color.primary': '#ffd400',
          'semantic.color.primary-hover': '#ffe066',
          'semantic.color.danger': '#ff5252',
          'semantic.color.success': '#00e676',
          'semantic.color.warning': '#ffd600',
          // CONFLICT: override points at a token id that does not exist.
          'semantic.color.focus-ring': { ref: 'color.focus.ring' },
          'semantic.space.page-padding': { ref: 'space.12' },
          // CONFLICT: spacing token overridden by a raw color literal.
          'semantic.space.card-padding': '#000000',
          'semantic.space.gap-md': { ref: 'space.6' },
          'semantic.radius.card': { ref: 'radius.sm' }
        }
      }
    ],

    // Static consumer references (simulated source assets). The unused-token
    // detector treats a token as used when it has incoming token edges OR a
    // usage record; rename rewrites both the token id and the CSS var snippet.
    usages: [
      { token: 'semantic.color.bg', file: 'src/styles/reset.css', selector: 'body', property: 'background', snippet: 'background: var(--semantic-color-bg);' },
      { token: 'semantic.color.surface', file: 'src/components/Card.css', selector: '.card', property: 'background', snippet: 'background: var(--semantic-color-surface);' },
      { token: 'semantic.color.text', file: 'src/styles/typography.css', selector: 'body', property: 'color', snippet: 'color: var(--semantic-color-text);' },
      { token: 'semantic.color.text-muted', file: 'src/components/Field.css', selector: '.field-hint', property: 'color', snippet: 'color: var(--semantic-color-text-muted);' },
      { token: 'semantic.color.border', file: 'src/components/Card.css', selector: '.card', property: 'border-color', snippet: 'border: 1px solid var(--semantic-color-border);' },
      { token: 'semantic.color.primary', file: 'src/components/Button.css', selector: '.btn-primary', property: 'background', snippet: 'background: var(--semantic-color-primary);' },
      { token: 'semantic.color.primary-hover', file: 'src/components/Button.css', selector: '.btn-primary:hover', property: 'background', snippet: 'background: var(--semantic-color-primary-hover);' },
      { token: 'semantic.color.danger', file: 'src/components/Button.css', selector: '.btn-danger', property: 'background', snippet: 'background: var(--semantic-color-danger);' },
      { token: 'semantic.color.success', file: 'src/components/Badge.css', selector: '.badge-success', property: 'background', snippet: 'background: var(--semantic-color-success);' },
      { token: 'semantic.color.warning', file: 'src/components/Badge.css', selector: '.badge-warning', property: 'background', snippet: 'background: var(--semantic-color-warning);' },
      { token: 'semantic.color.focus-ring', file: 'src/styles/focus.css', selector: ':focus-visible', property: 'outline', snippet: 'outline: 2px solid var(--semantic-color-focus-ring);' },
      { token: 'semantic.space.page-padding', file: 'src/styles/layout.css', selector: '.page', property: 'padding', snippet: 'padding: 0 var(--semantic-space-page-padding);' },
      { token: 'semantic.space.card-padding', file: 'src/components/Card.css', selector: '.card', property: 'padding', snippet: 'padding: var(--semantic-space-card-padding);' },
      { token: 'semantic.space.gap-sm', file: 'src/components/Tag.css', selector: '.tag-row', property: 'gap', snippet: 'gap: var(--semantic-space-gap-sm);' },
      { token: 'semantic.space.gap-md', file: 'src/components/Form.css', selector: '.form-row', property: 'gap', snippet: 'gap: var(--semantic-space-gap-md);' },
      { token: 'semantic.space.gap-lg', file: 'src/layout/Stack.css', selector: '.stack-lg', property: 'gap', snippet: 'gap: var(--semantic-space-gap-lg);' },
      { token: 'semantic.space.stack-gap', file: 'src/layout/Stack.css', selector: '.stack', property: 'gap', snippet: 'gap: var(--semantic-space-stack-gap);' },
      { token: 'semantic.radius.card', file: 'src/components/Card.css', selector: '.card', property: 'border-radius', snippet: 'border-radius: var(--semantic-radius-card);' },
      { token: 'semantic.radius.button', file: 'src/components/Button.css', selector: '.btn', property: 'border-radius', snippet: 'border-radius: var(--semantic-radius-button);' },
      { token: 'semantic.font.body', file: 'src/styles/typography.css', selector: 'body', property: 'font', snippet: 'font: var(--semantic-font-body);' },
      { token: 'semantic.font.h2', file: 'src/components/Heading.css', selector: 'h2', property: 'font', snippet: 'font: var(--semantic-font-h2);' },
      { token: 'semantic.font.h1', file: 'src/components/Heading.css', selector: 'h1', property: 'font', snippet: 'font: var(--semantic-font-h1);' },
      { token: 'semantic.font.caption', file: 'src/components/Caption.css', selector: '.caption', property: 'font', snippet: 'font: var(--semantic-font-caption);' }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
