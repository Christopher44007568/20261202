(function () {
  'use strict';
  const TDG = window.TDG;
  const store = TDG.store;

  const badge = document.getElementById('issueBadge');
  const detailEl = document.querySelector('token-detail');
  const issueEl = document.querySelector('issue-panel');
  const tabButtons = Array.from(document.querySelectorAll('.panel-tab'));

  function syncTabs() {
    const tab = store.state.rightTab;
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (detailEl) detailEl.hidden = tab !== 'detail';
    if (issueEl) issueEl.hidden = tab !== 'issues';
  }

  function syncBadge() {
    const an = store.getAnalysis();
    const dismissed = store.state.dismissedBroken;
    const brokenVisible = an.brokenRefs.filter((b) => !dismissed.has(b.key)).length;
    const total = an.cycleInfo.cycles.length + an.unused.length + an.conflicts.length + brokenVisible;
    if (badge) {
      badge.textContent = total > 99 ? '99+' : String(total);
      badge.hidden = total === 0;
      badge.classList.toggle('is-zero', total === 0);
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => store.setRightTab(btn.dataset.tab));
  });

  document.getElementById('exportBtn').addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('tdg:export'));
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (window.confirm('重置为内置示例数据？当前会话中的重命名与修复将全部还原。')) {
      store.reset();
      TDG.toast('已重置为内置示例数据', 'success');
    }
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (e.key === '/' && !typing) {
      e.preventDefault();
      const list = document.querySelector('token-list');
      if (list && list.focusSearch) list.focusSearch();
    }
  });

  store.subscribe(() => { syncTabs(); syncBadge(); });
  syncTabs();
  syncBadge();

  // Expose a small debug/automation handle.
  window.TDG_APP = { store, TDG };
  console.log('[TokenGraph] app ready —', store.getAnalysis().counts);
})();
