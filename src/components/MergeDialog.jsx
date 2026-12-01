import { useMemo, useState } from "react";
import { CATEGORIES, SOURCES } from "../data";
import Icon from "./Icons";
import Modal from "./Modal";

function MergeDialog({ targetNode, candidates, onClose, onConfirm }) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const selectedSet = new Set(selectedIds);
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const filteredCandidates = useMemo(
    () =>
      candidates.filter((node) =>
        [node.title, ...node.aliases, ...node.members.map((member) => member.name)]
          .join(" ")
          .toLocaleLowerCase("zh-CN")
          .includes(normalizedQuery),
      ),
    [candidates, normalizedQuery],
  );
  const selectedNodes = candidates.filter((node) => selectedSet.has(node.id));
  const finalSourceIds = new Set([
    ...targetNode.sourceIds,
    ...selectedNodes.flatMap((node) => node.sourceIds),
  ]);
  const addedAliasCount =
    selectedNodes.reduce((sum, node) => sum + node.aliases.length + 1, 0) +
    selectedNodes.length;

  const toggle = (id) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const confirm = () => {
    if (selectedNodes.length === 0) return;
    onConfirm(selectedNodes.flatMap((node) => node.memberIds));
  };

  return (
    <Modal className="merge-modal" labelledBy="merge-title" onClose={onClose}>
      <header className="modal-header">
        <span className="modal-icon"><Icon name="merge" size={22} /></span>
        <div>
          <span className="eyebrow">同义整理</span>
          <h2 id="merge-title">合并同义概念</h2>
          <p>合并后，所有概念名称、别名、来源和关系仍然保留。</p>
        </div>
      </header>

      <div className="merge-target">
        <span className="target-label">保留主概念</span>
        <div className="target-card">
          <span
            className="concept-glyph"
            style={{
              "--category-color": CATEGORIES[targetNode.concept.category].color,
              "--category-tint": CATEGORIES[targetNode.concept.category].tint,
            }}
          >
            {targetNode.title.slice(0, 1)}
          </span>
          <span className="target-copy">
            <strong>{targetNode.title}</strong>
            <small>
              {targetNode.aliases.slice(0, 3).join(" · ") || "暂无别名"} ·{" "}
              {targetNode.sourceIds.length} 个来源
            </small>
          </span>
          <span className="target-kept">作为显示名</span>
        </div>
      </div>

      <div className="merge-picker">
        <div className="merge-picker-heading">
          <div>
            <span className="eyebrow">选择同义词</span>
            <h3>并入其他概念</h3>
          </div>
          <span className="selection-count">已选 {selectedIds.length}</span>
        </div>
        <div className="merge-search search-box">
          <Icon name="search" size={17} />
          <input
            aria-label="搜索可合并概念"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索可合并的概念或别名"
            type="search"
            value={query}
          />
        </div>
        <div className="candidate-list">
          {filteredCandidates.map((node) => {
            const category = CATEGORIES[node.concept.category];
            const selected = selectedSet.has(node.id);
            return (
              <label
                className={`candidate-row${selected ? " is-selected" : ""}`}
                key={node.id}
              >
                <input
                  checked={selected}
                  onChange={() => toggle(node.id)}
                  type="checkbox"
                />
                <span className="candidate-check">
                  {selected && <Icon name="check" size={13} strokeWidth={2.5} />}
                </span>
                <span
                  className="concept-glyph"
                  style={{
                    "--category-color": category.color,
                    "--category-tint": category.tint,
                  }}
                >
                  {node.kind === "group" ? (
                    <Icon name="merge" size={15} />
                  ) : (
                    node.title.slice(0, 1)
                  )}
                </span>
                <span className="candidate-copy">
                  <span className="candidate-title">
                    {node.title}
                    {node.kind === "group" && (
                      <span className="mini-badge">{node.memberIds.length}</span>
                    )}
                  </span>
                  <span className="candidate-meta">
                    {node.aliases.slice(0, 3).join(" · ") || category.label} ·{" "}
                    {node.sourceIds.length} 个来源
                  </span>
                </span>
              </label>
            );
          })}
          {filteredCandidates.length === 0 && (
            <div className="candidate-empty">
              {candidates.length === 0
                ? "当前视图中没有其他可合并概念。"
                : "没有匹配的概念，换个搜索词试试。"}
            </div>
          )}
        </div>
      </div>

      <div className="merge-summary">
        <Icon name="info" size={17} />
        <p>
          {selectedIds.length
            ? `合并后将为 ${finalSourceIds.size} 个来源建立统一入口，并新增约 ${addedAliasCount} 个检索别名。`
            : "选择至少一个概念。合并只建立分组，不会删除任何底层数据。"}
        </p>
      </div>

      <footer className="modal-footer">
        <div className="source-preview" aria-label="合并后的来源">
          {[...finalSourceIds].slice(0, 6).map((sourceId) => {
            const source = SOURCES.find((item) => item.id === sourceId);
            return (
              <i
                key={sourceId}
                style={{ "--source-color": source?.color ?? "#94a3b8" }}
                title={source?.name}
              />
            );
          })}
          <span>{finalSourceIds.size} 个来源保留</span>
        </div>
        <div className="modal-footer-actions">
          <button className="secondary-button" onClick={onClose} type="button">
            取消
          </button>
          <button
            className="primary-button"
            disabled={selectedIds.length === 0}
            onClick={confirm}
            type="button"
          >
            <Icon name="merge" size={17} />
            确认合并
          </button>
        </div>
      </footer>
    </Modal>
  );
}

export default MergeDialog;
