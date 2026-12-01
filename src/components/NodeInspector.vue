<script setup>
import { computed } from 'vue'
import { NODE_TYPES, RELATION_TYPES } from '../data/seed'
import { getNodeType, getRelationType } from '../lib/argumentGraph'
import IconGlyph from './IconGlyph.vue'

const props = defineProps({
  node: { type: Object, default: null },
  relation: { type: Object, default: null },
  relations: { type: Array, required: true },
  nodeMap: { type: Object, required: true },
  assessment: { type: Object, default: null },
})

const emit = defineEmits([
  'update-node',
  'update-relation',
  'delete-node',
  'delete-relation',
  'select-relation',
  'edit-start',
  'close',
])

const typeOptions = computed(() => Object.entries(NODE_TYPES))
const relationOptions = computed(() => Object.entries(RELATION_TYPES))
const connectedRelations = computed(() => {
  if (!props.node) return []
  return props.relations.filter(
    (relation) => relation.from === props.node.id || relation.to === props.node.id,
  )
})

function update(field, value) {
  if (!props.node) return
  emit('update-node', { id: props.node.id, field, value })
}

function relationEndpoint(relation, side) {
  return props.nodeMap[relation[side]] || { title: '已删除节点', type: 'claim' }
}
</script>

<template>
  <div v-if="relation" class="inspector-panel">
    <div class="inspector-heading">
      <div>
        <span class="eyebrow">RELATION</span>
        <h2>关系属性</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭属性面板" @click="emit('close')">
        <IconGlyph name="close" :size="17" />
      </button>
    </div>

    <div class="relation-route">
      <span>{{ relationEndpoint(relation, 'from').title }}</span>
      <IconGlyph name="arrow-right" :size="16" />
      <span>{{ relationEndpoint(relation, 'to').title }}</span>
    </div>

    <div class="field-group">
      <label>关系类型</label>
      <div class="relation-kind-picker">
        <button
          v-for="[key, meta] in relationOptions"
          :key="key"
          type="button"
          :class="[`kind-${key}`, { active: relation.kind === key }]"
          @click="emit('update-relation', { id: relation.id, field: 'kind', value: key })"
        >
          <span>{{ key === 'support' ? '+' : '−' }}</span>
          {{ meta.label }}
        </button>
      </div>
    </div>

    <div class="field-group">
      <label for="relation-note">关系说明</label>
      <input
        id="relation-note"
        :value="relation.note"
        maxlength="24"
        placeholder="如：实地调研、替代解释"
        @focus="emit('edit-start', relation.id)"
        @input="emit('update-relation', { id: relation.id, field: 'note', value: $event.target.value })"
      />
      <small class="field-help">显示在画布的关系标签上，最多 24 字。</small>
    </div>

    <div class="relation-preview" :class="`preview-${relation.kind}`">
      <span>{{ getRelationType(relation.kind).label }}</span>
      这条关系会{{ relation.kind === 'support' ? '增强目标节点' : '削弱目标节点' }}的结构状态。
    </div>

    <div class="inspector-spacer"></div>
    <button class="danger-button" type="button" @click="emit('delete-relation', relation.id)">
      <IconGlyph name="trash" :size="16" />
      删除此关系
    </button>
  </div>

  <div v-else-if="node" class="inspector-panel">
    <div class="inspector-heading">
      <div>
        <span class="eyebrow">NODE PROPERTIES</span>
        <h2>节点属性</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭属性面板" @click="emit('close')">
        <IconGlyph name="close" :size="17" />
      </button>
    </div>

    <div class="selected-node-summary">
      <span
        class="selected-type-icon"
        :style="{ background: getNodeType(node.type).soft, color: getNodeType(node.type).color }"
      >
        {{ getNodeType(node.type).short }}
      </span>
      <div>
        <span class="type-label">{{ getNodeType(node.type).label }}节点</span>
        <strong>{{ node.title }}</strong>
      </div>
      <span v-if="assessment" class="status-chip" :class="`tone-${assessment.tone}`">
        <i></i>{{ assessment.label }}
      </span>
    </div>

    <div class="field-group">
      <label>节点类型</label>
      <div class="type-picker">
        <button
          v-for="[key, meta] in typeOptions"
          :key="key"
          type="button"
          :class="{ active: node.type === key }"
          :style="{ '--type-color': meta.color, '--type-soft': meta.soft }"
          @click="emit('update-node', { id: node.id, field: 'type', value: key })"
        >
          <span>{{ meta.short }}</span>
          {{ meta.label }}
        </button>
      </div>
    </div>

    <div class="field-group">
      <label for="node-title">标题</label>
      <input
        id="node-title"
        :value="node.title"
        maxlength="36"
        @focus="emit('edit-start', node.id)"
        @input="update('title', $event.target.value)"
      />
      <small class="field-help">{{ node.title.length }} / 36</small>
    </div>

    <div class="field-group">
      <label for="node-body">说明</label>
      <textarea
        id="node-body"
        :value="node.body"
        rows="3"
        maxlength="90"
        @focus="emit('edit-start', node.id)"
        @input="update('body', $event.target.value)"
      ></textarea>
    </div>

    <div class="status-detail">
      <div>
        <span>支持关系</span>
        <strong>{{ assessment?.supportCount || 0 }}</strong>
      </div>
      <div>
        <span>削弱关系</span>
        <strong>{{ assessment?.attackCount || 0 }}</strong>
      </div>
      <div>
        <span>发出关系</span>
        <strong>{{ assessment?.outgoingCount || 0 }}</strong>
      </div>
    </div>

    <div class="field-group connected-group">
      <label>关联关系 <span>{{ connectedRelations.length }}</span></label>
      <div v-if="connectedRelations.length" class="connected-list">
        <button
          v-for="item in connectedRelations"
          :key="item.id"
          type="button"
          @click="emit('select-relation', item)"
        >
          <i :class="`dot-${item.kind}`"></i>
          <span>
            <small>{{ item.from === node.id ? '发出' : '接收' }} · {{ getRelationType(item.kind).label }}</small>
            {{ item.from === node.id ? relationEndpoint(item, 'to').title : relationEndpoint(item, 'from').title }}
          </span>
          <IconGlyph name="chevron" :size="14" />
        </button>
      </div>
      <div v-else class="compact-empty">尚未连接任何关系</div>
    </div>

    <div class="inspector-spacer"></div>
    <div v-if="node.type === 'evidence'" class="delete-warning">
      删除证据后，相关支持关系会一并移除，受影响主张将立即重新计算。
    </div>
    <button class="danger-button" type="button" @click="emit('delete-node', node.id)">
      <IconGlyph name="trash" :size="16" />
      删除{{ getNodeType(node.type).label }}节点
    </button>
  </div>
</template>
