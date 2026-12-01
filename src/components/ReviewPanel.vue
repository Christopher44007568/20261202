<script setup>
import { computed } from 'vue'
import { getNodeType, getRelationType } from '../lib/argumentGraph'
import IconGlyph from './IconGlyph.vue'

const props = defineProps({
  nodes: { type: Array, required: true },
  relations: { type: Array, required: true },
  analysis: { type: Object, required: true },
  filters: { type: Object, required: true },
})

const emit = defineEmits(['select-node', 'set-view'])

const claims = computed(() => props.nodes.filter((node) => node.type === 'claim'))
const supportedClaims = computed(
  () => claims.value.filter((node) => props.analysis.assessments[node.id]?.status === 'supported'),
)
const coverage = computed(() =>
  claims.value.length ? Math.round((supportedClaims.value.length / claims.value.length) * 100) : 0,
)
const issueCount = computed(
  () =>
    props.analysis.unsupportedClaims.length +
    props.analysis.challengedClaims.length +
    props.analysis.rebuttedChains.length,
)

function stepKind(chain, index) {
  const from = chain.nodeIds[index]
  const to = chain.nodeIds[index + 1]
  const relation = props.relations.find(
    (item) => item.from === from && item.to === to,
  )
  return relation ? getRelationType(relation.kind) : { label: '关联', color: '#8a918d' }
}

function focusView(view) {
  emit('set-view', props.filters.view === view ? 'all' : view)
}
</script>

<template>
  <div class="review-panel">
    <div class="review-intro">
      <div>
        <span class="eyebrow">STRUCTURE AUDIT</span>
        <h2>结构检查</h2>
        <p>实时发现悬空主张与遭到削弱的论证路径。</p>
      </div>
      <div
        class="coverage-ring"
        :style="{ '--coverage': `${coverage}%`, '--ring-color': coverage >= 70 ? '#2d806c' : '#b6852d' }"
        :aria-label="`主张覆盖率 ${coverage}%`"
      >
        <div>
          <strong>{{ coverage }}%</strong>
          <span>主张覆盖</span>
        </div>
      </div>
    </div>

    <div class="audit-strap">
      <span><i class="audit-dot warning"></i>{{ analysis.counts.unsupported }} 未支持</span>
      <span><i class="audit-dot danger"></i>{{ analysis.counts.challenged }} 受质疑</span>
      <span><i class="audit-dot danger"></i>{{ analysis.counts.chains }} 条链</span>
    </div>

    <section class="review-section">
      <button class="review-section-head" type="button" @click="focusView('unsupported')">
        <span>
          <IconGlyph name="alert" :size="16" />
          未支持主张
        </span>
        <b>{{ analysis.unsupportedClaims.length }}</b>
      </button>

      <div v-if="analysis.unsupportedClaims.length" class="issue-list">
        <button
          v-for="claim in analysis.unsupportedClaims"
          :key="claim.id"
          class="issue-card unsupported"
          type="button"
          @click="emit('select-node', claim)"
        >
          <span class="issue-node-key">{{ getNodeType(claim.type).short }}</span>
          <span class="issue-copy">
            <strong>{{ claim.title }}</strong>
            <small>尚未连接到任何支持关系</small>
          </span>
          <IconGlyph name="chevron" :size="15" />
        </button>
      </div>
      <div v-else class="compact-empty">
        <IconGlyph name="check" :size="15" />
        所有主张都有直接支持
      </div>
    </section>

    <section class="review-section">
      <button class="review-section-head" type="button" @click="focusView('rebutted')">
        <span>
          <IconGlyph name="chain" :size="16" />
          被反驳链
        </span>
        <b>{{ analysis.rebuttedChains.length }}</b>
      </button>

      <div v-if="analysis.rebuttedChains.length" class="chain-list">
        <article
          v-for="(chain, chainIndex) in analysis.rebuttedChains"
          :key="chain.id"
          class="chain-card"
        >
          <header>
            <span>链 {{ String(chainIndex + 1).padStart(2, '0') }}</span>
            <button type="button" @click="focusView('rebutted')">
              <IconGlyph name="cursor" :size="13" />
              高亮
            </button>
          </header>
          <div class="chain-steps">
            <template v-for="(node, index) in chain.nodes" :key="node.id">
              <button type="button" class="chain-node" @click="emit('select-node', node)">
                <span
                  class="chain-node-icon"
                  :style="{
                    color: getNodeType(node.type).color,
                    background: getNodeType(node.type).soft,
                  }"
                >
                  {{ getNodeType(node.type).short }}
                </span>
                <span>
                  <small>{{ getNodeType(node.type).label }}</small>
                  <strong>{{ node.title }}</strong>
                </span>
              </button>
              <div
                v-if="index < chain.nodes.length - 1"
                class="chain-connector"
                :style="{ color: stepKind(chain, index).color }"
              >
                <span></span>
                <em>{{ stepKind(chain, index).label }}</em>
              </div>
            </template>
          </div>
          <p v-if="chain.target">影响结论：{{ chain.target.title }}</p>
        </article>
      </div>
      <div v-else class="compact-empty">
        <IconGlyph name="check" :size="15" />
        没有检测到反驳传播
      </div>
    </section>

    <section v-if="analysis.challengedClaims.length" class="review-section challenged-section">
      <div class="review-section-head static">
        <span>
          <IconGlyph name="inspect" :size="16" />
          受影响主张
        </span>
        <b>{{ analysis.challengedClaims.length }}</b>
      </div>
      <div class="challenged-tags">
        <button
          v-for="claim in analysis.challengedClaims"
          :key="claim.id"
          type="button"
          @click="emit('select-node', claim)"
        >
          {{ claim.title }}
        </button>
      </div>
    </section>

    <footer class="review-footer">
      <span class="live-dot"></span>
      节点状态由关系实时派生 · {{ issueCount }} 项审阅线索
    </footer>
  </div>
</template>
