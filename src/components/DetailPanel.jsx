import { CATEGORIES, RELATION_TYPES, SOURCES } from "../data";
import { getDisplayRelations } from "../model";
import Icon from "./Icons";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getDisplayTitle(displayId, groups, concepts) {
  const group = groups.find((item) => item.id === displayId);
  if (group) {
    return (
      concepts.find((concept) => concept.id === group.canonicalId)?.name ??
      "合并概念"
    );
  }
  return concepts.find((concept) => concept.id === displayId)?.name ?? "未显示概念";
}

function summarizeRelations(selectedNode, concepts, relations, groups) {
  if (!selectedNode) return { groups: [], externalCount: 0, internalCount: 0 };
  const all = getDisplayRelations(concepts, relations, groups, selectedNode.id);
  const external = new Map();
  let internalCount = 0;

  for (const relation of all) {
    if (relation.internal) {
      internalCount += 1;
      continue;
    }
    const key = `${relation.type}|${relation.direction}|${relation.otherDisplayId}`;
    if (!external.has(key)) {
      external.set(key, {
        ...relation,
        count: 0,
        otherTitle: getDisplayTitle(relation.otherDisplayId, groups, concepts),
      });
    }
    external.get(key).count += 1;
  }

  const relationGroups = Object.keys(RELATION_TYPES)
    .map((type) => ({
      type,
      items: [...external.values()].filter((item) => item.type === type),
    }))
    .filter((group) => group.items.length > 0);

  return {
    groups: relationGroups,
    externalCount: [...external.values()].reduce((sum, item) => sum + item.count, 0),
    internalCount,
  };
}

function HistoryList({ logs, compact = false }) {
  const visibleLogs = compact ? logs.slice(0, 3) : logs;
  if (visibleLogs.length === 0) {
    return <p className="history-empty">还没有变更记录。</p>;
  }

  return (
    <ol className={`history-list${compact ? " is-compact" : ""}`}>
      {visibleLogs.map((log) => (
        <li className="history-item" key={log.id}>
          <span className={`history-mark is-${log.type}`}>
            <Icon
              name={log.type === "merge" ? "merge" : log.type === "split" ? "split" : "database"}
              size={13}
            />
          </span>
          <span className="history-copy">
            <span className="history-title">{log.title}</span>
            <span className="history-detail">{log.detail}</span>
          </span>
          <time dateTime={new Date(log.at).toISOString()}>
            {dateFormatter.format(log.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}

function DetailPanel({
  selectedNode,
  concepts,
  relations,
  groups,
  sources,
  logs,
  onClose,
  onOpenMerge,
  onDissolve,
  onSplitMember,
}) {
  if (!selectedNode) {
    return (
      <aside className="detail-panel" aria-label="概念详情">
        <div className="detail-empty">
          <div className="detail-empty-graphic" aria-hidden="true">
            <span />
            <span />
            <span />
            <i />
            <i />
          </div>
          <span className="eyebrow">概念档案</span>
          <h2>选择一个概念</h2>
          <p>点击图中节点，查看定义、别名、来源和关系，或开始合并同义概念。</p>
          <div className="empty-tips">
            <span><i /> 按来源筛选知识范围</span>
            <span><i /> 合并后仍保留全部来源</span>
            <span><i /> 随时拆分并恢复原始关系</span>
          </div>
        </div>
        <section className="detail-history">
          <div className="detail-section-heading">
            <span className="eyebrow">本地记录</span>
            <h3>最近变更</h3>
          </div>
          <HistoryList compact logs={logs.length ? logs : []} />
        </section>
      </aside>
    );
  }

  const category = CATEGORIES[selectedNode.concept.category];
  const nodeSources = selectedNode.sourceIds
    .map((sourceId) => sources.find((source) => source.id === sourceId))
    .filter(Boolean);
  const relationSummary = summarizeRelations(selectedNode, concepts, relations, groups);
  const isGroup = selectedNode.kind === "group";

  return (
    <aside className="detail-panel is-populated" aria-label="概念详情">
      <header className="detail-header">
        <span className="eyebrow">概念档案</span>
        <button aria-label="关闭详情" className="icon-button" onClick={onClose} type="button">
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="detail-scroll">
        <div className="detail-title-block">
          <div className="detail-kicker">
            <span
              className="category-chip"
              style={{ "--chip-color": category.color, "--chip-tint": category.tint }}
            >
              {category.label}
            </span>
            {isGroup && (
              <span className="merged-chip">
                <Icon name="merge" size={12} />
                {selectedNode.memberIds.length} 个概念
              </span>
            )}
          </div>
          <h2>{selectedNode.title}</h2>
          <p className="title-aliases">
            {selectedNode.aliases.length
              ? selectedNode.aliases.slice(0, 3).join(" · ")
              : "暂无别名"}
          </p>
        </div>

        <section className="definition-card">
          <span className="eyebrow">定义</span>
          <p>{selectedNode.concept.definition}</p>
        </section>

        <div className="stat-strip">
          <span><strong>{selectedNode.sourceIds.length}</strong> 个来源</span>
          <span><strong>{relationSummary.externalCount}</strong> 条外部关系</span>
          <span><strong>{selectedNode.aliases.length}</strong> 个别名</span>
        </div>

        {isGroup && (
          <div className="merge-integrity">
            <Icon name="info" size={15} />
            <span>
              {selectedNode.memberIds.length} 个底层概念、{selectedNode.sourceIds.length}{" "}
              个来源和{" "}
              {relationSummary.externalCount + relationSummary.internalCount}{" "}
              条关系全部保留；拆分时可完整恢复。
            </span>
          </div>
        )}

        <section className="detail-section">
          <div className="detail-section-heading">
            <span className="eyebrow">检索入口</span>
            <h3>别名</h3>
          </div>
          <div className="alias-list">
            {selectedNode.aliases.length ? (
              selectedNode.aliases.map((alias) => <span key={alias}>{alias}</span>)
            ) : (
              <span className="muted-chip">暂无别名</span>
            )}
          </div>
        </section>

        <section className="detail-section">
          <div className="detail-section-heading">
            <span className="eyebrow">出处</span>
            <h3>来源</h3>
          </div>
          <ul className="source-detail-list">
            {nodeSources.map((source) => (
              <li key={source.id}>
                <i style={{ "--source-color": source.color }} />
                <span>
                  <strong>{source.name}</strong>
                  <small>{source.description}</small>
                </span>
                <span className="source-kind">{source.kind}</span>
              </li>
            ))}
          </ul>
        </section>

        {isGroup && (
          <section className="detail-section">
            <div className="detail-section-heading">
              <span className="eyebrow">可拆分</span>
              <h3>合并成员</h3>
            </div>
            <div className="member-list">
              {selectedNode.members.map((member) => (
                <div className="member-row" key={member.id}>
                  <span className="member-dot" />
                  <span className="member-copy">
                    <strong>{member.name}</strong>
                    <small>
                      {member.aliases.slice(0, 2).join(" · ") || "无别名"} ·{" "}
                      {member.sourceIds.length} 个来源
                    </small>
                  </span>
                  <button
                    className="mini-action"
                    onClick={() => onSplitMember(member.id)}
                    type="button"
                  >
                    拆出
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="detail-section">
          <div className="section-heading compact">
            <div>
              <span className="eyebrow">知识连接</span>
              <h3>关系</h3>
            </div>
            <span className="result-count">{relationSummary.externalCount}</span>
          </div>
          {relationSummary.groups.length > 0 ? (
            <div className="relation-groups">
              {relationSummary.groups.map((group) => {
                const config = RELATION_TYPES[group.type];
                return (
                  <div className="relation-group" key={group.type}>
                    <div className="relation-group-label">
                      <i style={{ "--relation-color": config.color }} />
                      {config.label}
                    </div>
                    {group.items.map((item) => (
                      <div
                        className="relation-row"
                        key={`${item.type}-${item.direction}-${item.otherDisplayId}`}
                      >
                        <span className="relation-direction">
                          {item.direction === "out" ? "→" : "←"}
                        </span>
                        <span>{item.otherTitle}</span>
                        {item.count > 1 && (
                          <span className="relation-multiplier">×{item.count}</span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="history-empty">当前概念没有外部关系。</p>
          )}
          {relationSummary.internalCount > 0 && (
            <div className="integrity-note">
              <Icon name="info" size={15} />
              <span>
                组内 {relationSummary.internalCount} 条关系已隐藏以避免自环，拆分后会原样恢复。
              </span>
            </div>
          )}
        </section>

        <section className="detail-section history-section">
          <div className="detail-section-heading">
            <span className="eyebrow">可追溯</span>
            <h3>变更记录</h3>
          </div>
          <HistoryList compact logs={logs} />
        </section>
      </div>

      <footer className="detail-actions">
        <button className="primary-button grow" onClick={onOpenMerge} type="button">
          <Icon name="merge" size={17} />
          继续合并
        </button>
        {isGroup && (
          <button className="danger-button" onClick={onDissolve} type="button">
            <Icon name="split" size={17} />
            拆分全部
          </button>
        )}
      </footer>
    </aside>
  );
}

export { HistoryList };
export default DetailPanel;
