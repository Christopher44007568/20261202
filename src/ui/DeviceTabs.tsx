import type { DeviceTab } from '../core/types';

interface Props {
  tabs: DeviceTab[];
  activeTabId: string | null;
  evidenceCountByTab: Map<string, number>;
  onSelect: (tabId: string) => void;
  onAdd: () => void;
  onRename: (tabId: string, name: string) => void;
  onRemove: (tabId: string) => void;
}

export function DeviceTabs({
  tabs,
  activeTabId,
  evidenceCountByTab,
  onSelect,
  onAdd,
  onRename,
  onRemove,
}: Props) {
  return (
    <div className="tab-bar" role="tablist" aria-label="设备标签页">
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            className={`tab ${active ? 'tab-active' : ''}`}
            role="tab"
            aria-selected={active}
          >
            <button type="button" className="tab-select" onClick={() => onSelect(tab.id)}>
              <input
                className="tab-name"
                value={tab.name}
                aria-label="设备标签页名称"
                onChange={(event) => onRename(tab.id, event.target.value)}
                onClick={(event) => event.stopPropagation()}
              />
              <span className="tab-count">{evidenceCountByTab.get(tab.id) ?? 0} 条证据</span>
            </button>
            {tabs.length > 1 && (
              <button
                type="button"
                className="icon-button"
                title="删除该标签页及其证据"
                onClick={() => onRemove(tab.id)}
              >
                ✕
              </button>
            )}
          </div>
        );
      })}
      <button type="button" className="tab-add" onClick={onAdd}>
        ＋ 新设备标签页
      </button>
    </div>
  );
}
