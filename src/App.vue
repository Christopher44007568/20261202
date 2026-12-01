<script setup>
import RouteMap from './components/RouteMap.vue'
import ControlPanel from './components/ControlPanel.vue'
import { useRoutePlanner } from './composables/useRoutePlanner'

const {
  map, closedHallIds, startId, endId,
  effectiveStart, effectiveEnd,
  mainPath, altPaths, bottlenecks, breakpoints, unreachableExhibits,
  toggleHall
} = useRoutePlanner()
</script>

<template>
  <div class="app">
    <header>
      <h1>展览动线关系设计器</h1>
      <span class="sub">{{ map.name }} · 数据来自本地样例 sampleMap.json</span>
    </header>
    <main>
      <ControlPanel
        :map="map"
        :closed-hall-ids="closedHallIds"
        :start-id="effectiveStart"
        :end-id="effectiveEnd"
        :main-path="mainPath"
        :alt-paths="altPaths"
        :bottlenecks="bottlenecks"
        :breakpoints="breakpoints"
        :unreachable-exhibits="unreachableExhibits"
        @toggle-hall="toggleHall"
        @update:start-id="v => (startId = v)"
        @update:end-id="v => (endId = v)"
      />
      <section class="canvas">
        <RouteMap
          :map="map"
          :closed-hall-ids="closedHallIds"
          :main-path="mainPath"
          :alt-paths="altPaths"
          :bottlenecks="bottlenecks"
          :breakpoints="breakpoints"
          :start-id="effectiveStart"
          :end-id="effectiveEnd"
          @toggle-hall="toggleHall"
        />
        <div class="legend">
          <span><i class="sw main"></i>主路径</span>
          <span><i class="sw alt"></i>替代路径</span>
          <span><i class="sw bn"></i>瓶颈路段</span>
          <span><i class="sw hall"></i>展厅（点击开关）</span>
          <span><i class="sw ex"></i>展项</span>
        </div>
      </section>
    </main>
  </div>
</template>

<style>
body { margin: 0; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; background: #eef1f6; color: #22314a; }
.app { max-width: 1440px; margin: 0 auto; padding: 16px 20px; }
header { display: flex; align-items: baseline; gap: 12px; margin-bottom: 14px; }
header h1 { font-size: 20px; margin: 0; }
header .sub { font-size: 12px; color: #7a828f; }
main { display: flex; gap: 16px; align-items: flex-start; }
.canvas { flex: 1; }
.legend { display: flex; gap: 18px; font-size: 12px; color: #5b6474; margin-top: 8px; }
.legend .sw { display: inline-block; width: 18px; height: 4px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
.sw.main { background: #1f9d55; }
.sw.alt { background: #e08a00; }
.sw.bn { background: #d63031; }
.sw.hall { background: #4a6fa5; }
.sw.ex { background: #f2b134; }
</style>
