import { useMemo, useState } from "react";
import {
  COLORS,
  FIELD_TYPES,
  getCompositePrimaryKey,
  getEntityRelationships,
  getFieldDependents,
  getForeignFieldIds,
  getRelationshipIssues,
  getRelationshipLabel,
  getEntityMap,
} from "../domain/erModel";
import Icon from "./Icon";

function ConstraintEditor({ entity, onCancel, onSave }) {
  const [name, setName] = useState(
    `uq_${entity.name}_${entity.constraints.length + 1}`,
  );
  const [fieldIds, setFieldIds] = useState([]);
  const canSave = fieldIds.length >= 2 && name.trim();

  function toggleField(fieldId) {
    setFieldIds((current) =>
      current.includes(fieldId)
        ? current.filter((id) => id !== fieldId)
        : [...current, fieldId],
    );
  }

  return (
    <div className="constraint-editor">
      <div className="constraint-editor__head">
        <div>
          <strong>复合唯一约束</strong>
          <span>选择至少两个字段，组合值必须唯一。</span>
        </div>
        <button className="icon-button icon-button--small" type="button" onClick={onCancel}>
          <Icon name="x" size={15} />
        </button>
      </div>
      <input
        className="compact-input"
        value={name}
        aria-label="约束名称"
        onChange={(event) => setName(event.target.value)}
      />
      <div className="constraint-fields">
        {entity.fields.map((field) => (
          <label key={field.id} className="check-row">
            <input
              type="checkbox"
              checked={fieldIds.includes(field.id)}
              onChange={() => toggleField(field.id)}
            />
            <span>{field.name}</span>
            <small>{field.type}</small>
          </label>
        ))}
      </div>
      <div className="constraint-editor__actions">
        <span>{fieldIds.length} 个字段</span>
        <button
          className="button button--primary button--small"
          type="button"
          disabled={!canSave}
          onClick={() =>
            onSave({
              name: name.trim(),
              type: "UNIQUE",
              fieldIds,
            })
          }
        >
          添加约束
        </button>
      </div>
    </div>
  );
}

export default function EntityInspector({
  entity,
  entities,
  relationships,
  onUpdateEntity,
  onUpdateField,
  onDeleteField,
  onAddField,
  onDeleteEntity,
  onToggleCollapse,
  onAddConstraint,
  onRemoveConstraint,
  onOpenNewRelationship,
  onSelectRelationship,
}) {
  const [showConstraintEditor, setShowConstraintEditor] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const entityMap = useMemo(() => getEntityMap(entities), [entities]);
  const primaryKeys = getCompositePrimaryKey(entity);
  const foreignFieldIds = getForeignFieldIds(entities, relationships, entity.id);
  const entityRelationships = getEntityRelationships(relationships, entity.id);
  const duplicateNames = useMemo(() => {
    const counts = new Map();
    entity.fields.forEach((field) => {
      const key = field.name.trim().toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return new Set(
      [...counts.entries()]
        .filter(([, count]) => count > 1)
        .map(([name]) => name),
    );
  }, [entity.fields]);

  return (
    <aside className="inspector">
      <div className="inspector__top">
        <div className="eyebrow">
          <Icon name="table" size={13} />
          实体检查器
        </div>
        <div className="entity-title-row">
          <button
            type="button"
            className="entity-color"
            style={{ background: entity.color }}
            title="更改颜色"
            onClick={() => setShowColorPicker((current) => !current)}
          />
          <input
            className="entity-title-input"
            value={entity.name}
            aria-label="实体名称"
            onChange={(event) => onUpdateEntity({ name: event.target.value })}
          />
          <button
            type="button"
            className="icon-button icon-button--small"
            title={entity.collapsed ? "展开" : "折叠"}
            onClick={() => onToggleCollapse(entity.id)}
          >
            <Icon name={entity.collapsed ? "expand" : "collapse"} size={16} />
          </button>
        </div>
        {showColorPicker && (
          <div className="color-picker">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={color === entity.color ? "is-active" : ""}
                style={{ background: color }}
                aria-label={`选择颜色 ${color}`}
                onClick={() => {
                  onUpdateEntity({ color });
                  setShowColorPicker(false);
                }}
              />
            ))}
          </div>
        )}
        <div className="entity-meta">
          <span className="schema-pill">public</span>
          <span>{entity.fields.length} 字段</span>
          <span>{entityRelationships.length} 关系</span>
        </div>
      </div>

      <div className="inspector__scroll">
        <section className="inspector-section">
          <div className="inspector-section__head">
            <div>
              <h3>字段</h3>
              <span className="count-badge">{entity.fields.length}</span>
            </div>
            <button className="text-button" type="button" onClick={onAddField}>
              <Icon name="plus" size={14} />
              添加字段
            </button>
          </div>

          <div className="field-list">
            {entity.fields.map((field) => {
              const isDuplicate = duplicateNames.has(field.name.trim().toLowerCase());
              const dependents = getFieldDependents(
                entities,
                relationships,
                entity.id,
                field.id,
              );
              return (
                <div className={`field-row${isDuplicate ? " has-error" : ""}`} key={field.id}>
                  <button
                    type="button"
                    className={`pk-toggle${field.primaryKey ? " is-active" : ""}`}
                    title={field.primaryKey ? "取消主键" : "设为主键"}
                    aria-label={`切换 ${field.name} 主键`}
                    onClick={() => onUpdateField(field.id, { primaryKey: !field.primaryKey })}
                  >
                    <Icon name="key" size={14} />
                  </button>
                  <input
                    className="field-name-input"
                    value={field.name}
                    aria-label={`字段名称 ${field.name}`}
                    onChange={(event) =>
                      onUpdateField(field.id, { name: event.target.value })
                    }
                  />
                  <div className="select-wrap field-type-select">
                    <select
                      value={field.type}
                      aria-label={`字段类型 ${field.name}`}
                      onChange={(event) =>
                        onUpdateField(field.id, { type: event.target.value })
                      }
                    >
                      {FIELD_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    <Icon name="chevronDown" size={12} />
                  </div>
                  <button
                    type="button"
                    className="icon-button icon-button--small field-delete"
                    title={
                      dependents.length
                        ? `删除字段；${dependents.length} 个关系将进入待处理`
                        : "删除字段"
                    }
                    aria-label={`删除字段 ${field.name}`}
                    onClick={() => onDeleteField(entity.id, field.id)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                  <div className="field-row__meta">
                    <label className="tiny-check">
                      <input
                        type="checkbox"
                        checked={!field.nullable}
                        onChange={(event) =>
                          onUpdateField(field.id, { nullable: !event.target.checked })
                        }
                      />
                      非空
                    </label>
                    {field.primaryKey && <span className="field-flag field-flag--pk">PK</span>}
                    {foreignFieldIds.has(field.id) && (
                      <span className="field-flag field-flag--fk">FK</span>
                    )}
                    {dependents.length > 0 && (
                      <span className="field-dependency">
                        {dependents.length} 个关系依赖
                      </span>
                    )}
                    {isDuplicate && <span className="field-warning">字段名重复</span>}
                  </div>
                </div>
              );
            })}
            {entity.fields.length === 0 && (
              <div className="inspector-empty">
                还没有字段。添加主键字段后才能定义可靠的关系。
              </div>
            )}
          </div>

          <div className={`key-summary${primaryKeys.length ? " is-ready" : " is-warning"}`}>
            <span className="key-summary__icon">
              <Icon name={primaryKeys.length ? "key" : "alert"} size={15} />
            </span>
            <div>
              <strong>
                {primaryKeys.length > 1
                  ? "复合主键"
                  : primaryKeys.length === 1
                    ? "单个主键"
                    : "缺少主键"}
              </strong>
              <span>
                {primaryKeys.length
                  ? primaryKeys.map((field) => field.name).join(" + ")
                  : "建议至少设置一个主键字段"}
              </span>
            </div>
          </div>
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <div>
              <h3>复合约束</h3>
              <span className="count-badge">{entity.constraints?.length || 0}</span>
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => setShowConstraintEditor(true)}
              disabled={entity.fields.length < 2}
            >
              <Icon name="plus" size={14} />
              添加
            </button>
          </div>
          {showConstraintEditor ? (
            <ConstraintEditor
              entity={entity}
              onCancel={() => setShowConstraintEditor(false)}
              onSave={(constraint) => {
                onAddConstraint(entity.id, constraint);
                setShowConstraintEditor(false);
              }}
            />
          ) : (
            <div className="constraint-list">
              {(entity.constraints || []).map((constraint) => (
                <div className="constraint-row" key={constraint.id}>
                  <span className="constraint-icon">
                    <Icon name="lock" size={14} />
                  </span>
                  <div>
                    <strong>{constraint.name}</strong>
                    <span>
                      UNIQUE ·{" "}
                      {constraint.fieldIds
                        .map((id) => entity.fields.find((field) => field.id === id)?.name)
                        .filter(Boolean)
                        .join(" + ") || "字段已删除"}
                    </span>
                  </div>
                  <button
                    className="icon-button icon-button--small"
                    type="button"
                    title="删除约束"
                    onClick={() => onRemoveConstraint(entity.id, constraint.id)}
                  >
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ))}
              {!entity.constraints?.length && (
                <div className="inspector-empty inspector-empty--compact">
                  暂无表级约束。可组合多个字段建立唯一约束。
                </div>
              )}
            </div>
          )}
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <div>
              <h3>关联关系</h3>
              <span className="count-badge">{entityRelationships.length}</span>
            </div>
            <button className="text-button" type="button" onClick={onOpenNewRelationship}>
              <Icon name="plus" size={14} />
              新建
            </button>
          </div>
          <div className="relation-mini-list">
            {entityRelationships.map((relationship) => {
              const issues = getRelationshipIssues(relationship, entities);
              return (
                <button
                  className={`relation-mini-row${issues.length ? " is-pending" : ""}`}
                  type="button"
                  key={relationship.id}
                  onClick={() => onSelectRelationship(relationship.id)}
                >
                  <span className="relation-mini-row__line" />
                  <span className="relation-mini-row__name">
                    {getRelationshipLabel(relationship, entityMap)}
                  </span>
                  <span className="mini-cardinality">{relationship.cardinality}</span>
                  {issues.length > 0 && <span className="pending-dot" />}
                </button>
              );
            })}
            {entityRelationships.length === 0 && (
              <div className="inspector-empty inspector-empty--compact">
                该实体尚未连接。创建关系以定义外键。
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="inspector__footer">
        <button
          className="danger-text-button"
          type="button"
          onClick={() => onDeleteEntity(entity.id)}
        >
          <Icon name="trash" size={14} />
          删除实体
        </button>
      </div>
    </aside>
  );
}
