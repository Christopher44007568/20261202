import {
  getEntityMap,
  getRelationshipIssues,
  getRelationshipLabel,
} from "../domain/erModel";
import Icon from "./Icon";

function EntityRow({
  entity,
  relationshipCount,
  selected,
  onSelect,
  onToggleCollapse,
}) {
  const hasPrimaryKey = entity.fields.some((field) => field.primaryKey);
  return (
    <div className={`entity-list-row${selected ? " is-selected" : ""}`}>
      <button className="entity-list-row__main" type="button" onClick={() => onSelect(entity.id)}>
        <span className="entity-swatch" style={{ background: entity.color }} />
        <span className="entity-list-row__text">
          <strong>{entity.name}</strong>
          <small>
            {entity.fields.length} 字段 · {relationshipCount} 关系
          </small>
        </span>
        {!hasPrimaryKey && <span className="entity-warning-dot" title="缺少主键" />}
      </button>
      <button
        className="entity-list-row__collapse"
        type="button"
        title={entity.collapsed ? "展开实体" : "折叠实体"}
        onClick={() => onToggleCollapse(entity.id)}
      >
        <Icon name={entity.collapsed ? "expand" : "collapse"} size={14} />
      </button>
    </div>
  );
}

function RelationshipRow({ relationship, entityMap, selected, onSelect }) {
  const issues = getRelationshipIssues(relationship, [...entityMap.values()]);
  return (
    <button
      className={`relationship-list-row${selected ? " is-selected" : ""}`}
      type="button"
      onClick={() => onSelect(relationship.id)}
    >
      <span className={`relationship-type relationship-type--${relationship.cardinality.replace(":", "-")}`}>
        {relationship.cardinality}
      </span>
      <span className="relationship-list-row__text">
        <strong>{getRelationshipLabel(relationship, entityMap)}</strong>
        <small>
          {relationship.mappings.length} 组映射
          {issues.length ? ` · ${issues.length} 项问题` : " · 校验通过"}
        </small>
      </span>
      <span className={`relationship-status${issues.length ? " is-pending" : ""}`} />
    </button>
  );
}

function PendingRow({
  entry,
  entityMap,
  onEdit,
  onDelete,
  onFocusEndpoint,
}) {
  const { relationship, issues } = entry;
  const endpointId = entityMap.has(relationship.sourceId)
    ? relationship.sourceId
    : entityMap.has(relationship.targetId)
      ? relationship.targetId
      : null;
  return (
    <div className="pending-row">
      <div className="pending-row__top">
        <span className="pending-row__alert">
          <Icon name="alert" size={15} />
        </span>
        <div>
          <strong>{getRelationshipLabel(relationship, entityMap)}</strong>
          <span>{relationship.cardinality} · {relationship.mappings.length} 组映射</span>
        </div>
        <span className="pending-count">{issues.length}</span>
      </div>
      <ul>
        {issues.slice(0, 2).map((issue, index) => (
          <li key={`${issue.code}-${index}`}>{issue.message}</li>
        ))}
      </ul>
      {issues.length > 2 && (
        <button className="pending-more" type="button" onClick={() => onEdit(relationship)}>
          另有 {issues.length - 2} 项问题
        </button>
      )}
      <div className="pending-row__actions">
        <button
          className="text-button"
          type="button"
          disabled={!endpointId}
          onClick={() => endpointId && onFocusEndpoint(endpointId)}
        >
          查看端点
        </button>
        <button className="text-button text-button--danger" type="button" onClick={() => onDelete(relationship.id)}>
          删除
        </button>
        <button className="button button--primary button--tiny" type="button" onClick={() => onEdit(relationship)}>
          修复
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({
  activeTab,
  onTabChange,
  entities,
  visibleEntities,
  relationships,
  visibleRelationships,
  pending,
  selectedEntityId,
  selectedRelationshipId,
  hasSearch,
  onSelectEntity,
  onToggleCollapse,
  onSelectRelationship,
  onAddEntity,
  onNewRelationship,
  onEditPending,
  onDeleteRelationship,
  onLoadLarge,
}) {
  const entityMap = getEntityMap(entities);
  const relationshipCounts = new Map();
  relationships.forEach((relationship) => {
    relationshipCounts.set(
      relationship.sourceId,
      (relationshipCounts.get(relationship.sourceId) || 0) + 1,
    );
    relationshipCounts.set(
      relationship.targetId,
      (relationshipCounts.get(relationship.targetId) || 0) + 1,
    );
  });

  return (
    <aside className="sidebar">
      <div className="sidebar__heading">
        <div>
          <span className="eyebrow">PUBLIC SCHEMA</span>
          <h2>数据模型</h2>
        </div>
        <button className="icon-button" type="button" title="新建实体" onClick={onAddEntity}>
          <Icon name="plus" size={17} />
        </button>
      </div>

      <div className="sidebar-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "entities"}
          className={activeTab === "entities" ? "is-active" : ""}
          onClick={() => onTabChange("entities")}
        >
          实体 <span>{visibleEntities.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "relationships"}
          className={activeTab === "relationships" ? "is-active" : ""}
          onClick={() => onTabChange("relationships")}
        >
          关系 <span>{visibleRelationships.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "pending"}
          className={`${activeTab === "pending" ? "is-active" : ""}${pending.length ? " has-alert" : ""}`}
          onClick={() => onTabChange("pending")}
        >
          待处理 <span>{pending.length}</span>
        </button>
      </div>

      {hasSearch && activeTab !== "pending" && (
        <div className="search-summary">
          当前筛选 {activeTab === "entities" ? visibleEntities.length : visibleRelationships.length} 项
        </div>
      )}

      <div className="sidebar__scroll">
        {activeTab === "entities" && (
          <div className="entity-list">
            {visibleEntities.map((entity) => (
              <EntityRow
                key={entity.id}
                entity={entity}
                relationshipCount={relationshipCounts.get(entity.id) || 0}
                selected={selectedEntityId === entity.id}
                onSelect={onSelectEntity}
                onToggleCollapse={onToggleCollapse}
              />
            ))}
            {visibleEntities.length === 0 && (
              <div className="sidebar-empty">
                <Icon name="search" size={20} />
                <strong>没有匹配的实体</strong>
                <span>尝试其他关键词或新建实体。</span>
              </div>
            )}
          </div>
        )}

        {activeTab === "relationships" && (
          <div className="relationship-list">
            {visibleRelationships.map((relationship) => (
              <RelationshipRow
                key={relationship.id}
                relationship={relationship}
                entityMap={entityMap}
                selected={selectedRelationshipId === relationship.id}
                onSelect={onSelectRelationship}
              />
            ))}
            {visibleRelationships.length === 0 && (
              <div className="sidebar-empty">
                <Icon name="relation" size={20} />
                <strong>没有匹配的关系</strong>
                <span>创建关系来连接实体。</span>
                <button className="button button--primary button--small" type="button" onClick={onNewRelationship}>
                  新建关系
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "pending" && (
          <div className="pending-list">
            {pending.length > 0 && (
              <div className="pending-banner">
                <Icon name="alert" size={17} />
                <div>
                  <strong>{pending.length} 个关系等待处理</strong>
                  <span>字段删除后关系不会被静默移除，可在此修复或删除。</span>
                </div>
              </div>
            )}
            {pending.map((entry) => (
              <PendingRow
                key={entry.relationship.id}
                entry={entry}
                entityMap={entityMap}
                onEdit={onEditPending}
                onDelete={onDeleteRelationship}
                onFocusEndpoint={onSelectEntity}
              />
            ))}
            {pending.length === 0 && (
              <div className="sidebar-empty sidebar-empty--success">
                <span className="empty-check"><Icon name="check" size={20} /></span>
                <strong>没有待处理关系</strong>
                <span>所有关系的端点和字段依赖均完整。</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="sidebar__footer">
        <button className="scale-demo-button" type="button" onClick={onLoadLarge}>
          <span><Icon name="layers" size={16} /></span>
          <div>
            <strong>加载 500 表演示</strong>
            <small>测试搜索与折叠</small>
          </div>
          <Icon name="chevron" size={15} />
        </button>
        <div className="local-only-note">
          <Icon name="lock" size={12} />
          本地工作区 · 自动保存
        </div>
      </div>
    </aside>
  );
}
