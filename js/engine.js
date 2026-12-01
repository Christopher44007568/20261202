/*
 * EmergencyEngine —— 纯前端计算内核（无 DOM 依赖，可在 Node 中直接测试）
 *
 * 计算内容：
 *  1. 基线调度：硬/软依赖最早开始 + 开始窗口约束 + 独占资源串行化
 *  2. 失败仿真：失败任务剔除后，按其 alternatives 枚举候选替代路径（计划）
 *  3. 阻断传播：硬依赖缺失/阻断 => 任务 blocked（软依赖不阻断）
 *  4. 互斥校验：两条候选路径若同时启用，在同一独占资源上的时间重叠
 *  5. 方案选择：阻断数 -> 窗口冲突数 -> 终点完工时间
 *  6. buildView：把计算结果翻译成 SVG 组件可直接消费的节点/连线状态
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EmergencyEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clockAt(min, baseMinutes) {
    var total = (baseMinutes || 8 * 60) + Math.round(min);
    var h = Math.floor(total / 60) % 24;
    var m = ((total % 60) + 60) % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function relAt(min) {
    return 'T+' + Math.round(min) + '′';
  }

  function edgeKey(from, to) {
    return from + '->' + to;
  }

  function indexModel(model) {
    var nodes = new Map();
    model.nodes.forEach(function (n) { nodes.set(n.id, n); });
    var out = new Map();
    var inn = new Map();
    model.nodes.forEach(function (n) { out.set(n.id, []); inn.set(n.id, []); });
    model.edges.forEach(function (e) {
      if (!nodes.has(e.from) || !nodes.has(e.to)) return;
      out.get(e.from).push(e);
      inn.get(e.to).push(e);
    });
    var resources = new Map();
    (model.resources || []).forEach(function (r) { resources.set(r.id, r); });
    return { nodes: nodes, out: out, inn: inn, resources: resources };
  }

  // 依据数据数组顺序做确定性 Kahn 拓扑排序
  function topoOrder(activeIds, edgeSet, idx) {
    var idSet = new Set(activeIds);
    var indeg = new Map();
    activeIds.forEach(function (id) { indeg.set(id, 0); });
    idx.out.forEach(function (edges, id) {
      if (!idSet.has(id)) return;
      edges.forEach(function (e) {
        if (idSet.has(e.to) && edgeSet.has(edgeKey(e.from, e.to))) {
          indeg.set(e.to, indeg.get(e.to) + 1);
        }
      });
    });
    var queue = activeIds.filter(function (id) { return indeg.get(id) === 0; });
    var order = [];
    var head = 0;
    while (head < queue.length) {
      var id = queue[head++];
      order.push(id);
      idx.out.get(id).forEach(function (e) {
        if (!idSet.has(e.to) || !edgeSet.has(edgeKey(e.from, e.to))) return;
        indeg.set(e.to, indeg.get(e.to) - 1);
        if (indeg.get(e.to) === 0) queue.push(e.to);
      });
    }
    return order;
  }

  /**
   * 对给定活动节点集合做资源约束调度。
   * 窗口 win=[最早开始, 最晚开始]；调度开始 = max(硬依赖结束, 软依赖结束, 窗口最早, 资源空闲)
   * 开始超过窗口最晚 => 记录 window-start 冲突（仍按最早可行时刻排程）。
   */
  function schedulePlan(model, activeIds, options) {
    options = options || {};
    var superseded = new Set(options.supersededEdges || []);
    var idx = indexModel(model);
    var active = new Set(activeIds);
    var edgeSet = new Set();
    model.edges.forEach(function (e) {
      if (active.has(e.from) && active.has(e.to)) edgeSet.add(edgeKey(e.from, e.to));
    });
    var order = topoOrder(activeIds, edgeSet, idx);
    var schedules = new Map();
    var blocked = new Map();
    var conflicts = [];
    var resourceBusyUntil = new Map();

    order.forEach(function (id) {
      var node = idx.nodes.get(id);
      var hardEnd = null;
      var softEnd = null;
      var reasons = [];

      idx.inn.get(id).forEach(function (e) {
        var key = edgeKey(e.from, e.to);
        if (!active.has(e.from)) {
          // 来源不在本计划中：
          //  - 备用分支节点（node.branch）未启用时，其接线天然不存在，忽略；
          //  - 主网络任务（即失败任务）的硬依赖若已被所选分支重新接入
          //    （superseded）则视为被替换；否则构成不可恢复的硬阻断。
          var sourceNode = idx.nodes.get(e.from);
          var isMainSource = sourceNode && !sourceNode.branch;
          if (e.type === 'hard' && isMainSource && !superseded.has(key)) {
            reasons.push('硬依赖 ' + e.from + ' 不可用（任务失败且无替代路径接入）');
          }
          return;
        }
        if (!edgeSet.has(key)) return;
        var srcSchedule = schedules.get(e.from);
        if (blocked.has(e.from)) {
          if (e.type === 'hard') reasons.push('硬依赖 ' + e.from + ' 已阻断，且无替代接入');
          return;
        }
        if (!srcSchedule) return;
        if (e.type === 'hard') {
          hardEnd = hardEnd === null ? srcSchedule.end : Math.max(hardEnd, srcSchedule.end);
        } else {
          softEnd = softEnd === null ? srcSchedule.end : Math.max(softEnd, srcSchedule.end);
        }
      });

      if (reasons.length) {
        blocked.set(id, reasons);
        return;
      }

      var earliest = Math.max(node.win[0], hardEnd === null ? -Infinity : hardEnd, softEnd === null ? -Infinity : softEnd);
      var resourceReady = node.res ? (resourceBusyUntil.get(node.res) || 0) : 0;
      var start = Math.max(earliest, resourceReady);
      var end = start + node.dur;
      schedules.set(id, { id: id, start: start, end: end });
      if (node.res) {
        resourceBusyUntil.set(node.res, Math.max(resourceBusyUntil.get(node.res) || 0, end));
      }
      if (start > node.win[1]) {
        conflicts.push({
          type: 'window-start',
          taskId: id,
          taskName: node.name,
          scheduledStart: start,
          scheduledEnd: end,
          windowLo: node.win[0],
          windowHi: node.win[1],
          overdueMinutes: start - node.win[1]
        });
      }
    });

    return { activeIds: activeIds.slice(), order: order, schedules: schedules, blocked: blocked, conflicts: conflicts };
  }

  function scheduleBaseline(model) {
    var mainIds = model.nodes.filter(function (n) { return !n.branch; }).map(function (n) { return n.id; });
    return schedulePlan(model, mainIds);
  }

  // 跨候选路径的独占资源重叠检测：只比较“不同任务编号”的占用，
  // 同一公共任务在各计划中是同一次执行，不算两条路径共同占用。
  function analyzeMutex(model, plans) {
    var resourceName = new Map((model.resources || []).map(function (r) { return [r.id, r.name]; }));
    var nodeById = new Map(model.nodes.map(function (n) { return [n.id, n]; }));
    var findings = [];
    var seq = 0;

    function entries(plan) {
      var list = [];
      plan.result.schedules.forEach(function (s, taskId) {
        var node = nodeById.get(taskId);
        if (node && node.res) {
          list.push({ taskId: taskId, res: node.res, start: s.start, end: s.end, planIndex: plan.index });
        }
      });
      return list;
    }

    for (var i = 0; i < plans.length; i++) {
      for (var j = i + 1; j < plans.length; j++) {
        var ea = entries(plans[i]);
        var eb = entries(plans[j]);
        ea.forEach(function (a) {
          eb.forEach(function (b) {
            if (a.res !== b.res || a.taskId === b.taskId) return;
            var overlapStart = Math.max(a.start, b.start);
            var overlapEnd = Math.min(a.end, b.end);
            if (overlapStart < overlapEnd) {
              seq += 1;
              findings.push({
                id: 'MX' + (seq < 10 ? '0' : '') + seq,
                resourceId: a.res,
                resourceName: resourceName.get(a.res) || a.res,
                planA: plans[i].index,
                planB: plans[j].index,
                tasks: [
                  { taskId: a.taskId, start: a.start, end: a.end, planIndex: a.planIndex },
                  { taskId: b.taskId, start: b.start, end: b.end, planIndex: b.planIndex }
                ],
                overlapStart: overlapStart,
                overlapEnd: overlapEnd,
                overlapMinutes: overlapEnd - overlapStart
              });
            }
          });
        });
      }
    }
    return findings;
  }

  // 选择最优候选计划：阻断数最少 > 窗口冲突最少 > 终点完工最早
  function selectPlan(model, plans) {
    var goalId = model.meta && model.meta.goalId;
    var bestIndex = 0;
    var bestKey = null;
    plans.forEach(function (plan) {
      var goal = goalId ? plan.result.schedules.get(goalId) : null;
      var goalEnd = goal ? goal.end : Number.POSITIVE_INFINITY;
      var key = plan.result.blocked.size * 100000 + plan.result.conflicts.length * 10000 + goalEnd;
      if (bestKey === null || key < bestKey) {
        bestKey = key;
        bestIndex = plan.index;
      }
    });
    return bestIndex;
  }

  /**
   * 失败仿真主入口。
   * 返回每个候选替代计划的完整调度、跨路径资源互斥发现与推荐计划。
   */
  function simulateFailure(model, failedId) {
    var idx = indexModel(model);
    var failed = idx.nodes.get(failedId);
    if (!failed) throw new Error('未知任务编号: ' + failedId);

    var mainIds = model.nodes.filter(function (n) { return !n.branch; }).map(function (n) { return n.id; });
    var alts = failed.alternatives || [];
    var plans = [];

    if (alts.length === 0) {
      var noAltActive = mainIds.filter(function (id) { return id !== failedId; });
      plans.push({
        index: 0, altId: null, label: '无替代任务', branch: null,
        result: schedulePlan(model, noAltActive, { supersededEdges: [] })
      });
    } else {
      alts.forEach(function (alt, i) {
        var altNode = idx.nodes.get(alt.id);
        var branch = altNode && altNode.branch ? altNode.branch : alt.id;
        var branchIds = model.nodes.filter(function (n) { return n.branch === branch; }).map(function (n) { return n.id; });
        var active = mainIds.filter(function (id) { return id !== failedId; }).concat(branchIds);
        var activeSet = new Set(active);
        var branchSet = new Set(branchIds);
        // 失败任务的硬出边若已被所选替代分支重新接线到同一目标，则视为被替代
        var superseded = [];
        (idx.out.get(failedId) || []).forEach(function (fe) {
          if (fe.type !== 'hard') return;
          var replaced = model.edges.some(function (be) {
            return be.to === fe.to && be.type === 'hard' &&
              branchSet.has(be.from) && activeSet.has(be.to);
          });
          if (replaced) superseded.push(edgeKey(fe.from, fe.to));
        });
        plans.push({
          index: i,
          altId: alt.id,
          label: alt.label || alt.id,
          branch: branch,
          result: schedulePlan(model, active, { supersededEdges: superseded })
        });
      });
    }

    var mutexConflicts = analyzeMutex(model, plans);
    var chosenIndex = selectPlan(model, plans);
    return { failedId: failedId, plans: plans, mutexConflicts: mutexConflicts, chosenIndex: chosenIndex };
  }

  // 供 UI / 组件使用的视图状态推导
  function buildView(model, baseline, sim, chosenIndex) {
    var nodeState = new Map();
    var edgeState = new Map();
    var altLinks = [];
    var mutexIds = new Set();
    var mutexConflicts = sim ? sim.mutexConflicts : [];
    mutexConflicts.forEach(function (c) {
      c.tasks.forEach(function (t) { mutexIds.add(t.taskId); });
    });

    var effectiveIndex = sim ? (chosenIndex == null ? sim.chosenIndex : chosenIndex) : 0;
    var activeResult = sim ? sim.plans[effectiveIndex].result : baseline;
    var chosenBranch = sim ? sim.plans[effectiveIndex].branch : null;

    model.nodes.forEach(function (node) {
      var state = {
        status: 'standby', start: null, end: null, conflict: null,
        reasons: [], branch: node.branch || null, mutex: mutexIds.has(node.id),
        branchActive: false, planIndex: null
      };

      if (!sim) {
        if (!node.branch) {
          var s0 = baseline.schedules.get(node.id);
          var cf0 = baseline.conflicts.find(function (c) { return c.taskId === node.id; });
          if (cf0) { state.status = 'window'; state.conflict = cf0; }
          else if (s0) { state.status = 'ok'; state.start = s0.start; state.end = s0.end; }
          else if (baseline.blocked.has(node.id)) { state.status = 'blocked'; state.reasons = baseline.blocked.get(node.id); }
        }
        nodeState.set(node.id, state);
        return;
      }

      if (node.id === sim.failedId) {
        state.status = 'failed';
        nodeState.set(node.id, state);
        return;
      }

      var chosenSched = activeResult.schedules.get(node.id);
      var chosenReasons = activeResult.blocked.get(node.id);
      if (chosenReasons) {
        state.status = 'blocked';
        state.reasons = chosenReasons;
        nodeState.set(node.id, state);
        return;
      }
      if (chosenSched) {
        var cf = activeResult.conflicts.find(function (c) { return c.taskId === node.id; });
        state.status = cf ? 'window' : 'ok';
        state.start = chosenSched.start;
        state.end = chosenSched.end;
        state.conflict = cf || null;
        state.planIndex = effectiveIndex;
        if (node.branch && node.branch === chosenBranch) state.branchActive = true;
        nodeState.set(node.id, state);
        return;
      }

      var elsewhere = null;
      sim.plans.forEach(function (plan) {
        if (plan.index === effectiveIndex) return;
        var s2 = plan.result.schedules.get(node.id);
        if (s2) elsewhere = { plan: plan, schedule: s2 };
      });
      if (elsewhere) {
        var cf2 = elsewhere.plan.result.conflicts.find(function (c) { return c.taskId === node.id; });
        state.status = 'rejected';
        state.start = elsewhere.schedule.start;
        state.end = elsewhere.schedule.end;
        state.planIndex = elsewhere.plan.index;
        state.conflict = cf2 || null;
      } else if (node.branch) {
        state.status = 'standby';
      } else {
        state.status = 'blocked';
        state.reasons = ['未进入当前执行计划'];
      }
      nodeState.set(node.id, state);
    });

    model.edges.forEach(function (e) {
      var key = edgeKey(e.from, e.to);
      if (!sim) {
        edgeState.set(key, e.type === 'soft' ? 'soft' : 'hard');
        return;
      }
      if (e.from === sim.failedId || e.to === sim.failedId) {
        edgeState.set(key, 'dead');
        return;
      }
      var inChosen = activeResult.activeIds.indexOf(e.from) >= 0 && activeResult.activeIds.indexOf(e.to) >= 0;
      if (inChosen) {
        if (activeResult.blocked.has(e.from) || activeResult.blocked.has(e.to)) {
          edgeState.set(key, 'dead');
        } else {
          edgeState.set(key, e.type === 'soft' ? 'active-soft' : 'active');
        }
        return;
      }
      var inOther = sim.plans.some(function (plan) {
        return plan.index !== effectiveIndex &&
          plan.result.activeIds.indexOf(e.from) >= 0 &&
          plan.result.activeIds.indexOf(e.to) >= 0;
      });
      edgeState.set(key, inOther ? 'rejected' : (e.type === 'soft' ? 'soft' : 'hard'));
    });

    model.nodes.forEach(function (node) {
      (node.alternatives || []).forEach(function (alt) {
        var linkState = 'normal';
        var label = '替代';
        if (sim && sim.failedId === node.id) {
          var pi = sim.plans.findIndex(function (p) { return p.altId === alt.id; });
          if (pi === effectiveIndex) { linkState = 'chosen'; label = '启用替代'; }
          else { linkState = 'rejected'; label = '互斥备选'; }
        }
        altLinks.push({ from: node.id, to: alt.id, state: linkState, label: label });
      });
    });

    return {
      nodeState: nodeState,
      edgeState: edgeState,
      altLinks: altLinks,
      mutexConflicts: mutexConflicts,
      chosenIndex: effectiveIndex,
      activeResult: activeResult,
      sim: sim
    };
  }

  return {
    clockAt: clockAt,
    relAt: relAt,
    edgeKey: edgeKey,
    indexModel: indexModel,
    schedulePlan: schedulePlan,
    scheduleBaseline: scheduleBaseline,
    analyzeMutex: analyzeMutex,
    simulateFailure: simulateFailure,
    buildView: buildView
  };
});
