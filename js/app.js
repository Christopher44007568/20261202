/*
 * app.js —— 页面控制器：持有模型/基线/仿真状态，驱动 <dependency-graph> 与侧栏面板。
 * 所有时间窗口与仿真结果均调用 EmergencyEngine 在前端计算。
 */
(function () {
  'use strict';

  var model = window.EmergencyData;
  var E = window.EmergencyEngine;
  var BASE_MIN = (model.meta && model.meta.baseMinutes) || 480;
  var nodeById = new Map(model.nodes.map(function (n) { return [n.id, n]; }));
  var resById = new Map((model.resources || []).map(function (r) { return [r.id, r]; }));

  var STATUS_META = {
    ok:       { label: '按计划排程',      pill: 'pill-ok',       row: 'rs-ok' },
    window:   { label: '时间窗口冲突',      pill: 'pill-window',   row: 'rs-window' },
    blocked:  { label: '分支阻断·无法继续', pill: 'pill-blocked', row: 'rs-blocked' },
    failed:   { label: '任务失败',         pill: 'pill-failed',  row: 'rs-failed' },
    standby:  { label: '备用任务（基线不启用）', pill: 'pill-standby', row: 'rs-standby' },
    rejected: { label: '候选路径·互斥未启用', pill: 'pill-rejected', row: 'rs-rejected' }
  };

  var state = {
    selectedId: 'T04',
    sim: null,
    chosenIndex: null,
    tab: 'report',
    activeScenario: 'T04'
  };
  var baseline = E.scheduleBaseline(model);

  var graph = document.getElementById('graph');
  var panelDetail = document.getElementById('panel-detail');
  var panelReport = document.getElementById('panel-report');
  var panelTable = document.getElementById('panel-table');
  var reportBadge = document.getElementById('reportBadge');
  var graphStatus = document.getElementById('graphStatus');

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }
  function clk(min) { return E.clockAt(min, BASE_MIN); }
  function winText(n) {
    return clk(n.win[0]) + '–' + clk(n.win[1]) + '（T+' + n.win[0] + ' ~ T+' + n.win[1] + ' 分钟）';
  }
  function statusMeta(s) { return STATUS_META[s] || STATUS_META.standby; }

  function currentView() {
    var idx = state.sim ? (state.chosenIndex == null ? state.sim.chosenIndex : state.chosenIndex) : 0;
    return E.buildView(model, baseline, state.sim, idx);
  }

  function refresh() {
    var view = currentView();
    graph.update({ model: model, view: view, selectedId: state.selectedId });
    renderDetail(view);
    renderReport(view);
    renderTable(view);
    updateChrome(view);
  }

  function updateChrome(view) {
    document.querySelectorAll('.tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
    });
    panelDetail.classList.toggle('hidden', state.tab !== 'detail');
    panelReport.classList.toggle('hidden', state.tab !== 'report');
    panelTable.classList.toggle('hidden', state.tab !== 'table');

    document.querySelectorAll('[data-scenario]').forEach(function (btn) {
      btn.classList.toggle('active-scenario', btn.getAttribute('data-scenario') === state.activeScenario);
    });

    if (state.sim) {
      var cp = state.sim.plans[view.chosenIndex];
      var problemCount = view.mutexConflicts.length + cp.result.conflicts.length + cp.result.blocked.size;
      reportBadge.hidden = problemCount === 0;
      reportBadge.textContent = String(problemCount);
      var goal = cp.result.schedules.get(model.meta.goalId);
      graphStatus.innerHTML =
        '仿真对象 <b>' + esc(state.sim.failedId) + '</b>（' + esc(nodeById.get(state.sim.failedId).name) + '）' +
        ' · 当前查看 <b>' + esc(cp.label) + '</b>' +
        (goal ? ' · 终点 ' + esc(model.meta.goalId) + ' 计划完工 <b>' + clk(goal.end) + '</b>' : ' · 终点不可达') +
        ' · 绿色=启用路径，紫色虚线=互斥备选，红色=失败/阻断，橙色脉冲=独占资源互斥任务';
    } else {
      var t14 = baseline.schedules.get(model.meta.goalId);
      reportBadge.hidden = true;
      graphStatus.innerHTML =
        '基线调度：' + model.nodes.length + ' 个节点（' + model.nodes.filter(function (n) { return !n.branch; }).length + ' 个主任务 + ' +
        model.nodes.filter(function (n) { return n.branch; }).length + ' 个备用分支任务）' +
        ' · 终点 <b>' + esc(model.meta.goalId) + '</b> 计划完工 <b>' + clk(t14.end) + '</b>' +
        ' · 全部开始窗口满足，独占资源已串行化无重叠';
    }
  }

  function switchTab(name) { state.tab = name; refresh(); }

  function runFailure(id) {
    state.sim = E.simulateFailure(model, id);
    state.chosenIndex = state.sim.chosenIndex;
    state.selectedId = id;
    state.activeScenario = ['T04', 'T05', 'T12'].indexOf(id) >= 0 ? id : null;
    state.tab = 'report';
    refresh();
  }

  function resetAll() {
    state.sim = null;
    state.chosenIndex = null;
    state.activeScenario = null;
    state.tab = 'detail';
    refresh();
  }

  function choosePlan(index) {
    state.chosenIndex = index;
    refresh();
  }

  function selectNode(id, toDetail) {
    if (!nodeById.has(id)) return;
    state.selectedId = id;
    if (toDetail) state.tab = 'detail';
    refresh();
  }

  /* ---------------- 节点详情面板 ---------------- */
  function renderDetail(view) {
    var n = nodeById.get(state.selectedId);
    if (!n) { panelDetail.innerHTML = ''; return; }
    var st = view.nodeState.get(n.id) || { status: 'standby' };
    var meta = statusMeta(st.status);
    var res = n.res ? resById.get(n.res) : null;

    var incoming = model.edges.filter(function (e) { return e.to === n.id; });
    var outgoing = model.edges.filter(function (e) { return e.from === n.id; });
    function depList(list, direction) {
      if (!list.length) return '<span class="item-detail">无</span>';
      return list.map(function (e) {
        var other = direction === 'in' ? e.from : e.to;
        var label = e.type === 'hard' ? '硬' : '软';
        var color = e.type === 'hard' ? '#64748b' : '#0d9488';
        return '<span class="task-code" style="background:' + (e.type === 'hard' ? '#f1f5f9' : '#ccfbf1') +
          ';color:' + color + '">' + esc(other) + '·' + label + '</span>';
      }).join(' ');
    }

    var planValue;
    if (st.start != null) {
      planValue = '<span class="mono">' + clk(st.start) + ' – ' + clk(st.end) + '</span>（T+' + st.start + ' ~ T+' + st.end + ' 分钟）';
    } else {
      planValue = esc(meta.label);
    }

    var callout = '';
    if (st.conflict) {
      var c = st.conflict;
      callout += '<div class="field conflict-field full" style="grid-column:1/-1;margin-top:10px">' +
        '<div class="k">时间窗口冲突（精确到任务编号）</div>' +
        '<div class="v" style="color:#b45309;font-size:12.5px">任务 <span class="task-code conflict-code">' + esc(c.taskId) + '</span> ' + esc(c.taskName) +
        ' 计划开始 <span class="mono">' + clk(c.scheduledStart) + '（T+' + c.scheduledStart + '）</span>，晚于窗口上限 <span class="mono">' + clk(c.windowHi) + '（T+' + c.windowHi + '）</span>，超出 ' + c.overdueMinutes + ' 分钟。</div></div>';
    }
    if (st.reasons && st.reasons.length) {
      callout += '<div class="field blocked-field full" style="grid-column:1/-1;margin-top:10px">' +
        '<div class="k">无法继续的原因</div><div class="v" style="color:#b91c1c;font-size:12.5px">' +
        st.reasons.map(esc).join('<br>') + '</div></div>';
    }
    if (st.mutex) {
      callout += '<div class="field" style="grid-column:1/-1;margin-top:10px;background:#fff7ed;border-color:#fed7aa">' +
        '<div class="k" style="color:#c2410c">独占资源互斥</div>' +
        '<div class="v" style="color:#9a3412;font-size:12.5px">该任务出现在跨替代路径的同一独占资源重叠占用中，详见“模拟报告”。</div></div>';
    }

    var altHtml = (n.alternatives && n.alternatives.length)
      ? '<div class="alt-list">' + n.alternatives.map(function (a) {
          var an = nodeById.get(a.id);
          return '<button type="button" class="alt-chip" data-alt-select="' + esc(a.id) + '">' +
            '<span class="alt-id">' + esc(a.id) + '</span>' +
            '<span class="alt-name">' + esc(a.label || (an ? an.name : a.id)) +
            (an ? '<br><span style="color:#94a3b8;font-size:11px">' + esc(an.role) + ' · 耗时 ' + an.dur + '′ · 窗口 ' + winText(an) + '</span>' : '') +
            '</span><span class="alt-go">查看 →</span></button>';
        }).join('') + '</div>'
      : '<div class="item-detail" style="margin-top:6px">该任务未声明替代任务；失败后其硬依赖下游将进入阻断分支。</div>';

    panelDetail.innerHTML =
      '<div class="detail-head"><span class="detail-id">' + esc(n.id) + '</span>' +
      '<div class="detail-title"><h3>' + esc(n.name) + '</h3><p>' + esc(n.role) +
        (n.branch ? ' · 备用分支 ' + esc(n.branch) : '') + '</p></div></div>' +
      '<span class="status-pill ' + meta.pill + '">' + esc(meta.label) + '</span>' +
      '<div class="field-grid">' +
        '<div class="field full"><div class="k">开始窗口（允许开始区间）</div><div class="v mono">' + esc(winText(n)) + '</div></div>' +
        '<div class="field"><div class="k">最短耗时</div><div class="v">' + n.dur + ' 分钟</div></div>' +
        '<div class="field"><div class="k">责任角色</div><div class="v">' + esc(n.role) + '</div></div>' +
        '<div class="field full"><div class="k">独占资源</div><div class="v">' + (res ? esc(res.name) + ' <span class="mono" style="color:#94a3b8;font-size:11px">(' + esc(res.id) + ' · 独占)</span>' : '不占用独占资源') + '</div></div>' +
        '<div class="field full"><div class="k">当前计算排程</div><div class="v" style="font-size:12.5px">' + planValue + '</div></div>' +
        '<div class="field full"><div class="k">上游依赖</div><div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">' + depList(incoming, 'in') + '</div></div>' +
        '<div class="field full"><div class="k">下游依赖</div><div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">' + depList(outgoing, 'out') + '</div></div>' +
      '</div>' + callout +
      '<div class="field" style="margin-top:12px"><div class="k">替代任务</div>' + altHtml + '</div>' +
      '<button type="button" class="btn btn-fail" data-run-fail="' + esc(n.id) + '">模拟「' + esc(n.id) + ' ' + n.name + '」失败</button>' +
      '<div class="hint-box">提示：也可以<b>双击图中节点</b>直接模拟失败；仿真后在“模拟报告”中切换不同替代路径，查看资源互斥与窗口冲突的精确任务编号。</div>';
  }

  /* ---------------- 模拟报告面板 ---------------- */
  function chainHtml(ids, suffix) {
    if (!ids.length && !suffix) return '<span class="item-detail">—</span>';
    var chips = ids.map(function (id, i) {
      var node = nodeById.get(id);
      var chip = '<span class="chain-node" title="' + esc(node ? node.name : id) + '">' + esc(id) + '</span>';
      return (i ? '<span class="chain-arrow">→</span>' : '') + chip;
    }).join('');
    if (suffix) chips += '<span class="chain-arrow">→</span><span class="chain-node" style="border-color:#cbd5e1;color:#475569;background:#f8fafc">' + esc(suffix) + '</span>';
    return '<div class="chain">' + chips + '</div>';
  }

  function renderReport(view) {
    if (!state.sim) {
      var t14 = baseline.schedules.get(model.meta.goalId);
      var mainCount = model.nodes.filter(function (n) { return !n.branch; }).length;
      panelReport.innerHTML =
        '<div class="report-empty"><div class="big">◈</div><h3>失败仿真控制台</h3>' +
        '<p>选择顶部场景按钮，或在图中<b>单击节点后点“模拟失败”</b>，也可以<b>双击节点</b>。</p>' +
        '<p>引擎将在前端完成：开始窗口约束、独占资源串行化、替代路径枚举、跨路径资源互斥校验与阻断传播。</p>' +
        '<div class="baseline-summary">' +
          '<div class="stat"><div class="num">' + model.nodes.length + '</div><div class="lbl">节点总数（主 ' + mainCount + ' / 备用 ' + (model.nodes.length - mainCount) + '）</div></div>' +
          '<div class="stat"><div class="num">' + clk(t14.end) + '</div><div class="lbl">基线终点完工</div></div>' +
          '<div class="stat"><div class="num" style="color:#059669">0</div><div class="lbl">基线窗口冲突</div></div>' +
        '</div>' +
        '<div class="hint-box">推荐先看场景 <b>① T04 侦检失败</b>：同一任务的两条替代路径会暴露通信中继车的独占时间重叠，系统按互斥规则择一启用。</div>' +
        '</div>';
      return;
    }

    var sim = state.sim;
    var chosen = sim.plans[view.chosenIndex];
    var chosenGoal = chosen.result.schedules.get(model.meta.goalId);
    var blockedIds = Array.from(chosen.result.blocked.keys());
    var winConflicts = chosen.result.conflicts;
    var mx = sim.mutexConflicts;

    var conclusionParts = [];
    conclusionParts.push('失败任务 <span class="task-code">' + esc(sim.failedId) + '</span> ' + esc(nodeById.get(sim.failedId).name) +
      ' 已从执行计划中剔除。');
    if (chosen.altId) {
      conclusionParts.push('当前启用替代方案 <b>' + esc(chosen.label) + '</b>（替代根任务 ' + esc(chosen.altId) + '，分支 ' + esc(chosen.branch) + '）。');
    } else {
      conclusionParts.push('该任务<b>未声明替代任务</b>，仅能沿硬依赖传播阻断。');
    }
    conclusionParts.push(chosenGoal
      ? '终点 <span class="task-code">' + esc(model.meta.goalId) + '</span> 计划完工 <b>' + clk(chosenGoal.end) + '（T+' + chosenGoal.end + '′）</b>。'
      : '终点 <span class="task-code">' + esc(model.meta.goalId) + '</span> 不可达。');
    if (mx.length) conclusionParts.push('检测到 <b>' + mx.length + '</b> 组跨候选路径的独占资源时间重叠；两条替代路径按 XOR 互斥规则只启用当前路径，<b>不会共同占用同一独占资源</b>。');
    if (winConflicts.length) conclusionParts.push('发现 <b style="color:#b45309">' + winConflicts.length + '</b> 个时间窗口冲突，已精确到任务编号。');
    if (blockedIds.length) conclusionParts.push('存在 <b style="color:#b91c1c">' + blockedIds.length + '</b> 个无法继续的阻断任务：' + blockedIds.map(function (id) { return '<span class="task-code">' + esc(id) + '</span>'; }).join(' ') + '。');
    var conclusionClass = blockedIds.length ? 'bad' : (winConflicts.length ? '' : 'good');

    var html = '<div class="report-title"><h3>仿真报告</h3>' +
      '<span class="status-pill pill-failed" style="margin:0">失败：' + esc(sim.failedId) + '</span></div>' +
      '<div class="report-conclusion ' + conclusionClass + '">' + conclusionParts.join(' ') + '</div>';

    // 替代路径评估 / 切换
    html += '<section class="report-section"><h4>可替代路径评估（点击卡片切换图中路径）</h4>';
    sim.plans.forEach(function (p) {
      var pGoal = p.result.schedules.get(model.meta.goalId);
      var isActive = p.index === view.chosenIndex;
      var isRecommended = p.index === sim.chosenIndex;
      var mutexInvolved = mx.some(function (c) { return c.planA === p.index || c.planB === p.index; });
      var branchIds = p.result.order.filter(function (id) {
        var n = nodeById.get(id);
        return n && n.branch === p.branch;
      });
      var tags = '';
      if (isActive) tags += '<span class="pc-tag viewing">当前查看/启用</span>';
      if (isRecommended) tags += '<span class="pc-tag chosen">引擎推荐</span>';
      if (mutexInvolved) tags += '<span class="pc-tag mutex">独占资源互斥</span>';
      if (p.result.blocked.size) tags += '<span class="pc-tag bad">阻断 ' + p.result.blocked.size + '</span>';
      if (p.result.conflicts.length) tags += '<span class="pc-tag bad">窗口冲突 ' + p.result.conflicts.length + '</span>';
      html += '<div class="plan-card ' + (isActive ? 'active' : '') + (!isActive && mutexInvolved ? ' excluded' : '') + '" data-plan-index="' + p.index + '" role="button" tabindex="0">' +
        '<div class="pc-head"><span class="pc-name">路径 ' + (p.index + 1) + ' · ' + esc(p.label) + '</span>' + tags + '</div>' +
        '<div class="pc-meta">替代根任务：<span class="mono">' + esc(p.altId || '无') + '</span>' +
        ' · 终点完工：' + (pGoal ? '<b class="mono">' + clk(pGoal.end) + '</b>（T+' + pGoal.end + '′）' : '<b style="color:#b91c1c">不可达</b>') +
        ' · 窗口冲突 ' + p.result.conflicts.length + ' · 阻断 ' + p.result.blocked.size + '</div>' +
        chainHtml(branchIds, '汇合主链 → ' + model.meta.goalId) +
        '</div>';
    });
    html += '</section>';

    // 独占资源互斥
    html += '<section class="report-section mutex"><h4>独占资源互斥校验（两条替代路径不得共同占用）</h4>';
    if (mx.length) {
      mx.forEach(function (c) {
        var tA = c.tasks[0], tB = c.tasks[1];
        html += '<div class="mutex-item"><div class="item-title">' +
          '<span>资源 ' + esc(c.resourceName) + '（<span class="task-code">' + esc(c.resourceId) + '</span>）</span>' +
          '<span class="pc-tag mutex">' + esc(c.id) + '</span></div>' +
          '<div class="item-detail">' +
          '候选路径 ' + (c.planA + 1) + ' 的 <span class="task-code">' + esc(tA.taskId) + '</span> 占用区间 <span class="mono">' + clk(tA.start) + '–' + clk(tA.end) + '</span>（T+' + tA.start + '~T+' + tA.end + '）<br>' +
          '候选路径 ' + (c.planB + 1) + ' 的 <span class="task-code">' + esc(tB.taskId) + '</span> 占用区间 <span class="mono">' + clk(tB.start) + '–' + clk(tB.end) + '</span>（T+' + tB.start + '~T+' + tB.end + '）<br>' +
          '<b>时间重叠：<span class="mono">' + clk(c.overlapStart) + '–' + clk(c.overlapEnd) + '</span>，共 ' + c.overlapMinutes + ' 分钟。</b><br>' +
          '结论：两条路径若同时启用会双重占用同一独占资源；仿真按互斥（XOR）仅启用当前所选路径，另一路径保留为“互斥备选”，图中以紫色虚线与橙色脉冲标记。' +
          '</div></div>';
      });
    } else {
      html += '<div class="ok-line">未发现跨替代路径的独占资源时间重叠；当前计划内同一资源的任务已按时间串行化，不存在双重占用。</div>';
    }
    html += '</section>';

    // 时间窗口冲突
    html += '<section class="report-section window"><h4>时间窗口冲突（精确到任务编号）</h4>';
    if (winConflicts.length) {
      winConflicts.forEach(function (c) {
        html += '<div class="conflict-item"><div class="item-title"><span class="task-code">' + esc(c.taskId) + '</span>' + esc(c.taskName) + '</div>' +
          '<div class="item-detail">' +
          '允许开始窗口：<span class="mono">' + clk(c.windowLo) + '–' + clk(c.windowHi) + '</span>（T+' + c.windowLo + ' ~ T+' + c.windowHi + '）<br>' +
          '计算计划开始：<b class="mono" style="color:#b45309">' + clk(c.scheduledStart) + '（T+' + c.scheduledStart + '）</b>' +
          '，晚于窗口上限 <span class="mono">' + clk(c.windowHi) + '（T+' + c.windowHi + '）</span>，冲突 ' + c.overdueMinutes + ' 分钟。<br>' +
          '该任务在图中以琥珀色描边与“!”标记；调度表同步标红。' +
          '</div></div>';
      });
    } else {
      html += '<div class="ok-line">当前所选路径中，全部任务的计算开始时刻均落在各自开始窗口内，无窗口冲突。</div>';
    }
    html += '</section>';

    // 无法继续的分支
    var deadKeys = Array.from(view.edgeState.entries()).filter(function (kv) { return kv[1] === 'dead'; }).map(function (kv) { return kv[0]; });
    html += '<section class="report-section dead"><h4>无法继续的分支</h4>';
    if (blockedIds.length) {
      blockedIds.forEach(function (id) {
        var n = nodeById.get(id);
        html += '<div class="dead-item"><div class="item-title"><span class="task-code">' + esc(id) + '</span>' + esc(n ? n.name : id) + ' · 阻断</div>' +
          '<div class="item-detail">' + chosen.result.blocked.get(id).map(esc).join('<br>') + '</div></div>';
      });
      if (deadKeys.length) {
        html += '<div class="item-detail" style="margin-top:6px">中断连线：<div class="chain">' + deadKeys.map(function (k) {
          var parts = k.split('->');
          return '<span class="chain-node" style="border-color:#fca5a5;color:#b91c1c;background:#fff">' + esc(parts[0]) + ' → ' + esc(parts[1]) + '</span>';
        }).join('') + '</div></div>';
      }
    } else {
      html += '<div class="ok-line">当前所选路径的所有硬依赖分支均可继续；软依赖（如情报/协同链路）中断不会阻断主流程。</div>';
    }
    html += '</section>';

    panelReport.innerHTML = html;
  }

  /* ---------------- 调度表面板 ---------------- */
  var ROW_SHORT = {
    ok: '正常', window: '窗口冲突', blocked: '阻断', failed: '失败', standby: '备用', rejected: '互斥备选'
  };

  function renderTable(view) {
    var rows = model.nodes.map(function (n) {
      var st = view.nodeState.get(n.id) || { status: 'standby' };
      var meta = statusMeta(st.status);
      var plan = st.start != null
        ? '<span class="clock" style="color:' + (st.status === 'window' ? '#b45309' : '#047857') + ';font-weight:700">' +
          clk(st.start) + '–' + clk(st.end) + '</span>' +
          ' <span style="color:#94a3b8">T+' + st.start + '~' + st.end + '</span>'
        : '<span style="color:#94a3b8">未排程</span>';
      return '<div class="sched-row' + (n.id === state.selectedId ? ' row-selected' : '') + '" data-row-id="' + esc(n.id) + '" role="button" tabindex="0">' +
        '<div class="sr-top"><span class="tid">' + esc(n.id) + '</span>' +
        '<span class="sr-name">' + esc(n.name) + '</span>' +
        '<span class="row-status ' + meta.row + '">' + (ROW_SHORT[st.status] || st.status) + '</span></div>' +
        '<div class="sr-line"><span>' + esc(n.role) + '</span><span>最短耗时 ' + n.dur + '′</span></div>' +
        '<div class="sr-line"><span class="clock">窗口 ' + clk(n.win[0]) + '–' + clk(n.win[1]) + '</span><span>' + plan + '</span></div>' +
        (n.branch ? '<div class="sr-branch">备用分支：' + esc(n.branch) + '</div>' : '') +
        '</div>';
    }).join('');

    var caption = state.sim
      ? '当前仿真：失败任务 ' + state.sim.failedId + '，图/表采用所选路径（报告中可切换）的前端计算结果。'
      : '基线调度（备用分支任务不参与执行，标记为“备用”）。';

    panelTable.innerHTML =
      '<div class="hint-box" style="margin-top:0;margin-bottom:10px">' + esc(caption) + ' 点击任意条目可在“节点详情”中查看该任务的窗口、角色、资源与替代任务。</div>' +
      '<div class="sched-list">' + rows + '</div>';
  }

  /* ---------------- 事件绑定 ---------------- */
  document.getElementById('scenarioBar').addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-scenario]');
    if (btn) runFailure(btn.getAttribute('data-scenario'));
  });
  document.getElementById('resetBtn').addEventListener('click', resetAll);
  document.querySelectorAll('.tabs .tab').forEach(function (btn) {
    btn.addEventListener('click', function () { state.tab = btn.getAttribute('data-tab'); refresh(); });
  });
  graph.addEventListener('graph-select', function (ev) { selectNode(ev.detail.id, true); });
  graph.addEventListener('graph-fail', function (ev) { runFailure(ev.detail.id); });

  document.querySelector('.side').addEventListener('click', function (ev) {
    var altChip = ev.target.closest('[data-alt-select]');
    if (altChip) { selectNode(altChip.getAttribute('data-alt-select'), true); return; }
    var failBtn = ev.target.closest('[data-run-fail]');
    if (failBtn) { runFailure(failBtn.getAttribute('data-run-fail')); return; }
    var planCard = ev.target.closest('[data-plan-index]');
    if (planCard) { choosePlan(Number(planCard.getAttribute('data-plan-index'))); return; }
    var row = ev.target.closest('[data-row-id]');
    if (row) { selectNode(row.getAttribute('data-row-id'), true); }
  });
  document.querySelector('.side').addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var planCard = ev.target.closest ? ev.target.closest('[data-plan-index]') : null;
    if (planCard) {
      ev.preventDefault();
      choosePlan(Number(planCard.getAttribute('data-plan-index')));
      return;
    }
    var rowEl = ev.target.closest ? ev.target.closest('[data-row-id]') : null;
    if (rowEl) {
      ev.preventDefault();
      selectNode(rowEl.getAttribute('data-row-id'), true);
    }
  });

  window.EmergencyApp = {
    runFailure: runFailure,
    reset: resetAll,
    choosePlan: choosePlan,
    selectNode: function (id) { selectNode(id, true); },
    getState: function () { return { selectedId: state.selectedId, sim: state.sim ? state.sim.failedId : null, chosenIndex: state.chosenIndex, tab: state.tab }; },
    model: model, engine: E, baseline: baseline
  };

  // 首屏直接展示头条场景：T04 失败的双替代路径 + 独占资源互斥
  runFailure('T04');
})();
