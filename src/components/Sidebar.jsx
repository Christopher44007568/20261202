import { CATEGORIES, SOURCES } from "../data";
import Icon from "./Icons";

function Sidebar({
  concepts,
  nodes,
  search,
  onSearch,
  selectedSources,
  onToggleSource,
  onSelectAllSources,
  onClearSources,
  selectedId,
  onSelectNode,
  totalConceptCount,
  isOpen = false,
  onClose,
}) {
  const allSelected = selectedSources.size === SOURCES.length;

  return (
    <aside
      className={`sidebar${isOpen ? " is-open" : ""}`}
      aria-label="筛选与概念列表"
    >
      <div className="sidebar-scroll">
        <div className="sidebar-mobile-head">
          <span>筛选与概念</span>
          <button aria-label="关闭筛选面板" className="icon-button" onClick={onClose} type="button">
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="search-box">
          <Icon name="search" size={17} />
          <input
            id="concept-search"
            aria-label="搜索概念或别名"
            onChange={(event) => onSearch(event.target.value)}
            placeholder="搜索概念、别名或定义"
            type="search"
            value={search}
          />
          <kbd>⌘ K</kbd>
        </div>

        <section className="sidebar-section sources-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">知识出处</span>
              <h2>来源筛选</h2>
            </div>
            <button
              className="text-button"
              onClick={allSelected ? onClearSources : onSelectAllSources}
              type="button"
            >
              {allSelected ? "清空" : "全选"}
            </button>
          </div>
          <p className="section-caption">
            已选择 {selectedSources.size} / {SOURCES.length} 个来源
          </p>
          <div className="source-list">
            {SOURCES.map((source) => {
              const count = concepts.filter((concept) =>
                concept.sourceIds.includes(source.id),
              ).length;
              const checked = selectedSources.has(source.id);
              return (
                <label
                  className={`source-row${checked ? " is-checked" : ""}`}
                  key={source.id}
                  title={source.description}
                >
                  <input
                    checked={checked}
                    onChange={() => onToggleSource(source.id)}
                    type="checkbox"
                  />
                  <span className="native-check" aria-hidden="true">
                    {checked && <Icon name="check" size={12} strokeWidth={2.4} />}
                  </span>
                  <span
                    className="source-swatch"
                    style={{ "--source-color": source.color }}
                  />
                  <span className="source-copy">
                    <span className="source-name">{source.name}</span>
                    <span className="source-meta">{source.description}</span>
                  </span>
                  <span className="source-count">{count}</span>
                </label>
              );
            })}
          </div>
        </section>

        <section className="sidebar-section concept-section">
          <div className="section-heading compact">
            <div>
              <span className="eyebrow">当前视图</span>
              <h2>概念</h2>
            </div>
            <span className="result-count">{nodes.length}</span>
          </div>
          <div className="concept-list">
            {nodes.map((node) => {
              const category = CATEGORIES[node.concept.category];
              return (
                <button
                  aria-pressed={selectedId === node.id}
                  className={`concept-row${selectedId === node.id ? " is-active" : ""}`}
                  key={node.id}
                  onClick={() => onSelectNode(node.id)}
                  type="button"
                >
                  <span
                    className="concept-glyph"
                    style={{
                      "--category-color": category.color,
                      "--category-tint": category.tint,
                    }}
                  >
                    {node.kind === "group" ? (
                      <Icon name="merge" size={16} />
                    ) : (
                      node.title.slice(0, 1)
                    )}
                  </span>
                  <span className="concept-row-copy">
                    <span className="concept-row-title">
                      {node.title}
                      {node.kind === "group" && (
                        <span className="mini-badge">{node.memberIds.length}</span>
                      )}
                    </span>
                    <span className="concept-row-meta">
                      {node.kind === "group"
                        ? `${node.memberIds.length} 个概念已合并`
                        : category.label}
                      {node.aliases.length > 0 && ` · ${node.aliases.length} 个别名`}
                    </span>
                  </span>
                  <span className="source-dots" aria-hidden="true">
                    {node.sourceIds.slice(0, 3).map((sourceId) => {
                      const source = SOURCES.find((item) => item.id === sourceId);
                      return (
                        <i
                          key={sourceId}
                          style={{ "--dot-color": source?.color ?? "#94a3b8" }}
                        />
                      );
                    })}
                  </span>
                </button>
              );
            })}
            {nodes.length === 0 && (
              <div className="list-empty">
                没有匹配的概念，尝试调整来源或搜索词。
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="local-note">
        <span className="local-icon">
          <Icon name="database" size={18} />
        </span>
        <span>
          <strong>本地知识库</strong>
          <small>
            {totalConceptCount} 个底层概念 · 状态仅保存在此浏览器
          </small>
        </span>
      </div>
    </aside>
  );
}

export default Sidebar;
