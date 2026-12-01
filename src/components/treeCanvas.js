// SVG 故障树画布：节点使用标准故障树符号
// 与门：平顶圆弧底；或门：尖顶弧底；基础事件：圆；中间事件：矩形
import { LAYOUT } from '../faultTree.js';

const TYPE_COLORS = {
  and: 'var(--and)',
  or: 'var(--or)',
  basic: 'var(--basic)',
  intermediate: 'var(--intermediate)',
};

export default {
  props: {
    layout: { type: Object, required: true },
    tree: { type: Object, required: true },
    selectedId: { type: String, default: null },
    highlightIds: { type: Array, default: () => [] },
    pathIds: { type: Array, default: () => [] },
    problemIds: { type: Array, default: () => [] },
  },
  emits: ['select'],
  setup(props, { emit }) {
    const highlightSet = Vue.computed(() => new Set(props.highlightIds));
    const pathSet = Vue.computed(() => new Set(props.pathIds));
    const problemSet = Vue.computed(() => new Set(props.problemIds));
    const visibleNodes = Vue.computed(() =>
      [...props.layout.positions.entries()]
        .filter(([id]) => props.tree.nodes[id])
        .map(([id, pos]) => ({ id, pos, node: props.tree.nodes[id] })));

    const edgePoints = (edge) => {
      const from = props.layout.positions.get(edge.from);
      const to = props.layout.positions.get(edge.to);
      if (!from || !to) return null;
      return {
        x1: from.x + from.width / 2,
        y1: from.y + from.height,
        x2: to.x + to.width / 2,
        y2: to.y,
      };
    };

    const edgeInPath = (edge) =>
      pathSet.value.has(edge.from) && pathSet.value.has(edge.to);

    return {
      LAYOUT,
      TYPE_COLORS,
      highlightSet,
      pathSet,
      problemSet,
      visibleNodes,
      edgePoints,
      edgeInPath,
      onSelect: (id) => emit('select', id),
    };
  },
  template: `
    <svg :width="layout.width" :height="layout.height" role="img" aria-label="故障树画布">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5"
                markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#6b7aa3"></path>
        </marker>
      </defs>

      <g v-for="edge in layout.edges" :key="edge.from + '-' + edge.to">
        <line
          v-bind="edgePoints(edge)"
          :stroke="edgeInPath(edge) ? 'var(--path-glow)' : '#6b7aa3'"
          :stroke-width="edgeInPath(edge) ? 3 : 1.6"
          marker-end="url(#arrow)"
        ></line>
      </g>

      <g
        v-for="item in visibleNodes"
        :key="item.id"
        :transform="'translate(' + item.pos.x + ',' + item.pos.y + ')'"
        class="node-group"
        @click="onSelect(item.id)"
      >
        <rect
          v-if="highlightSet.has(item.id)"
          :x="-6" :y="-6"
          :width="LAYOUT.nodeWidth + 12" :height="LAYOUT.nodeHeight + 12"
          rx="10" fill="none" stroke="var(--highlight)" stroke-width="2.5"
          stroke-dasharray="6 4"
        ></rect>
        <rect
          v-if="pathSet.has(item.id) && !highlightSet.has(item.id)"
          :x="-5" :y="-5"
          :width="LAYOUT.nodeWidth + 10" :height="LAYOUT.nodeHeight + 10"
          rx="9" fill="none" stroke="var(--path-glow)" stroke-width="2"
        ></rect>

        <path
          v-if="item.node.type === 'and'"
          :d="'M0,0 H' + LAYOUT.nodeWidth +
               ' V' + (LAYOUT.nodeHeight - 26) +
               ' Q' + (LAYOUT.nodeWidth / 2) + ',' + (LAYOUT.nodeHeight + 18) +
               ' 0,' + (LAYOUT.nodeHeight - 26) + ' Z'"
          :fill="TYPE_COLORS.and" fill-opacity="0.22"
          :stroke="TYPE_COLORS.and" stroke-width="2"
        ></path>
        <path
          v-else-if="item.node.type === 'or'"
          :d="'M0,' + (LAYOUT.nodeHeight - 26) +
               ' Q' + (LAYOUT.nodeWidth * 0.18) + ',-14 ' +
               (LAYOUT.nodeWidth / 2) + ',2' +
               ' Q' + (LAYOUT.nodeWidth * 0.82) + ',-14 ' +
               LAYOUT.nodeWidth + ',' + (LAYOUT.nodeHeight - 26) +
               ' Q' + (LAYOUT.nodeWidth / 2) + ',' + (LAYOUT.nodeHeight + 14) +
               ' 0,' + (LAYOUT.nodeHeight - 26) + ' Z'"
          :fill="TYPE_COLORS.or" fill-opacity="0.22"
          :stroke="TYPE_COLORS.or" stroke-width="2"
        ></path>
        <ellipse
          v-else-if="item.node.type === 'basic'"
          :cx="LAYOUT.nodeWidth / 2" :cy="LAYOUT.nodeHeight / 2"
          :rx="LAYOUT.nodeWidth / 2" :ry="LAYOUT.nodeHeight / 2"
          :fill="TYPE_COLORS.basic" fill-opacity="0.22"
          :stroke="TYPE_COLORS.basic" stroke-width="2"
        ></ellipse>
        <rect
          v-else
          :width="LAYOUT.nodeWidth" :height="LAYOUT.nodeHeight" rx="4"
          :fill="TYPE_COLORS.intermediate" fill-opacity="0.2"
          :stroke="TYPE_COLORS.intermediate" stroke-width="2"
        ></rect>

        <circle
          v-if="problemSet.has(item.id)"
          :cx="LAYOUT.nodeWidth - 4" cy="6" r="7"
          fill="var(--danger)"
        ></circle>
        <text
          v-if="problemSet.has(item.id)"
          :x="LAYOUT.nodeWidth - 4" y="10"
          text-anchor="middle" font-size="10" fill="#fff"
        >!</text>

        <text
          :x="LAYOUT.nodeWidth / 2" :y="LAYOUT.nodeHeight / 2 - 4"
          text-anchor="middle" font-size="12" fill="var(--text)" class="node-label"
        >{{ shortLabel(item.node.label) }}</text>
        <text
          :x="LAYOUT.nodeWidth / 2" :y="LAYOUT.nodeHeight / 2 + 12"
          text-anchor="middle" font-size="10" fill="var(--muted)"
        >{{ typeText(item.node.type) }}</text>
      </g>
    </svg>
  `,
  methods: {
    shortLabel(label) {
      return label.length > 9 ? `${label.slice(0, 8)}…` : label;
    },
    typeText(type) {
      return { and: '与门', or: '或门', basic: '基础事件', intermediate: '中间事件' }[type];
    },
  },
};
