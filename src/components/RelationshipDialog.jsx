import { useEffect, useMemo, useState } from "react";
import {
  CARDINALITIES,
  createRelationship,
  getEntityMap,
  getField,
  validateRelationship,
} from "../domain/erModel";
import Icon from "./Icon";

function chooseInitialMappings(draft, entityMap) {
  const source = entityMap.get(draft.sourceId);
  const target = entityMap.get(draft.targetId);
  if (!source?.fields.length || !target?.fields.length) return draft.mappings || [];

  const sourceKeys = source.fields.filter((field) => field.primaryKey);
  const targetKeys = target.fields.filter((field) => field.primaryKey);
  const sourceField = sourceKeys[0] || source.fields[0];
  const compatibleTarget =
    targetKeys.find((field) => field.type === sourceField.type) ||
    target.fields.find((field) => field.type === sourceField.type) ||
    target.fields[0];

  return [
    {
      sourceFieldId: sourceField.id,
      targetFieldId: compatibleTarget.id,
      sourceFieldName: sourceField.name,
      targetFieldName: compatibleTarget.name,
    },
  ];
}

function autoMatchMappings(source, target) {
  if (!source?.fields.length || !target?.fields.length) return [];
  const sourceKeys = source.fields.filter((field) => field.primaryKey);
  const targetKeys = target.fields.filter((field) => field.primaryKey);
  const pairs = [];

  targetKeys.forEach((targetField) => {
    const sourceField = sourceKeys.find(
      (field) =>
        field.type === targetField.type &&
        !pairs.some((pair) => pair.sourceFieldId === field.id),
    );
    if (sourceField) {
      pairs.push({
        sourceFieldId: sourceField.id,
        targetFieldId: targetField.id,
        sourceFieldName: sourceField.name,
        targetFieldName: targetField.name,
      });
    }
  });

  if (pairs.length) return pairs;
  return chooseInitialMappings({ sourceId: source.id, targetId: target.id }, new Map([
    [source.id, source],
    [target.id, target],
  ]));
}

function EntitySelect({ label, value, entities, tone, onChange }) {
  return (
    <label className={`field-control entity-select entity-select--${tone}`}>
      <span>{label}</span>
      <div className="select-wrap">
        <span className="entity-select__dot" />
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">选择实体…</option>
          {entities.map((entity) => (
            <option key={entity.id} value={entity.id}>
              {entity.name}
            </option>
          ))}
          {value && !entities.some((entity) => entity.id === value) && (
            <option value={value}>缺失实体 · {value}</option>
          )}
        </select>
        <Icon name="chevronDown" size={14} />
      </div>
    </label>
  );
}

function FieldSelect({ value, fields, missingName, onChange }) {
  const exists = fields.some((field) => field.id === value);
  return (
    <div className="select-wrap mapping-select">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">选择字段…</option>
        {fields.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name} · {field.type}
            {field.primaryKey ? " · PK" : ""}
          </option>
        ))}
        {value && !exists && (
          <option value={value}>已删除 · {missingName || value}</option>
        )}
      </select>
      <Icon name="chevronDown" size={14} />
    </div>
  );
}

export default function RelationshipDialog({
  initialRelationship,
  mode,
  entities,
  relationships,
  onClose,
  onSave,
}) {
  const entityMap = useMemo(() => getEntityMap(entities), [entities]);
  const [draft, setDraft] = useState(() => {
    const relationship = initialRelationship || createRelationship();
    if (!relationship.mappings?.length && relationship.sourceId && relationship.targetId) {
      return {
        ...relationship,
        mappings: chooseInitialMappings(relationship, entityMap),
      };
    }
    return {
      ...relationship,
      mappings: (relationship.mappings || []).map((mapping) => ({ ...mapping })),
    };
  });

  const validation = useMemo(
    () =>
      validateRelationship(
        draft,
        entities,
        relationships,
        initialRelationship?.id,
      ),
    [draft, entities, initialRelationship?.id, relationships],
  );

  const source = entityMap.get(draft.sourceId);
  const target = entityMap.get(draft.targetId);
  const isEditing = mode === "edit";

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function updateEndpoint(side, entityId) {
    setDraft((current) => {
      const next = { ...current, [`${side}Id`]: entityId, mappings: [] };
      if (next.sourceId && next.targetId) {
        next.mappings = chooseInitialMappings(next, entityMap);
      }
      return next;
    });
  }

  function updateMapping(index, side, fieldId) {
    setDraft((current) => {
      const sourceEntity =
        side === "source" ? entityMap.get(current.sourceId) : null;
      const targetEntity =
        side === "target" ? entityMap.get(current.targetId) : null;
      const field = getField(sourceEntity || targetEntity, fieldId);
      return {
        ...current,
        mappings: current.mappings.map((mapping, mappingIndex) =>
          mappingIndex === index
            ? {
                ...mapping,
                [`${side}FieldId`]: fieldId,
                [`${side}FieldName`]: field?.name || "",
              }
            : mapping,
        ),
      };
    });
  }

  function addMapping() {
    setDraft((current) => ({
      ...current,
      mappings: [
        ...current.mappings,
        { sourceFieldId: "", targetFieldId: "", sourceFieldName: "", targetFieldName: "" },
      ],
    }));
  }

  function removeMapping(index) {
    setDraft((current) => ({
      ...current,
      mappings: current.mappings.filter((_, mappingIndex) => mappingIndex !== index),
    }));
  }

  function applyAutoMatch() {
    setDraft((current) => ({
      ...current,
      mappings: autoMatchMappings(
        entityMap.get(current.sourceId),
        entityMap.get(current.targetId),
      ),
    }));
  }

  function save() {
    if (!validation.valid) return;
    const mappings = draft.mappings.map((mapping) => ({
      ...mapping,
      sourceFieldName:
        getField(source, mapping.sourceFieldId)?.name || mapping.sourceFieldName || "",
      targetFieldName:
        getField(target, mapping.targetFieldId)?.name || mapping.targetFieldName || "",
    }));
    onSave({
      ...draft,
      name: draft.name.trim(),
      mappings,
    });
  }

  const typeMismatchIndexes = new Set(
    validation.issues
      .filter((issue) => issue.code === "TYPE_MISMATCH" || issue.code === "MISSING_FIELD")
      .map((issue) => issue.mappingIndex)
      .filter((index) => index !== undefined),
  );

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="relation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="relation-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div className="dialog-heading">
            <span className="dialog-heading__icon">
              <Icon name="relation" size={20} />
            </span>
            <div>
              <h2 id="relation-dialog-title">
                {isEditing ? "编辑关系" : "新建关系"}
              </h2>
              <p>映射字段将作为外键约束，保存前会完成本地校验。</p>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} title="关闭">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="dialog-body">
          <section className="dialog-section">
            <div className="section-heading">
              <span className="section-index">01</span>
              <div>
                <h3>连接端点</h3>
                <p>选择关系的源实体和目标实体。</p>
              </div>
            </div>
            <div className="endpoint-grid">
              <EntitySelect
                label="源实体"
                value={draft.sourceId}
                entities={entities}
                tone="source"
                onChange={(value) => updateEndpoint("source", value)}
              />
              <div className="endpoint-arrow">
                <Icon name="relation" size={20} />
              </div>
              <EntitySelect
                label="目标实体"
                value={draft.targetId}
                entities={entities}
                tone="target"
                onChange={(value) => updateEndpoint("target", value)}
              />
            </div>
          </section>

          <section className="dialog-section">
            <div className="section-heading">
              <span className="section-index">02</span>
              <div>
                <h3>基数类型</h3>
                <p>一对一、多对多，或常见的其他基数。</p>
              </div>
            </div>
            <div className="cardinality-options">
              {CARDINALITIES.map((cardinality) => (
                <button
                  key={cardinality.value}
                  type="button"
                  className={`cardinality-option${draft.cardinality === cardinality.value ? " is-active" : ""}`}
                  onClick={() =>
                    setDraft((current) => ({ ...current, cardinality: cardinality.value }))
                  }
                >
                  <span>{cardinality.value}</span>
                  <strong>{cardinality.label}</strong>
                  <small>{cardinality.hint}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="dialog-section dialog-section--mapping">
            <div className="section-heading section-heading--row">
              <span className="section-index">03</span>
              <div>
                <h3>字段映射</h3>
                <p>添加多组映射即可定义复合外键约束。</p>
              </div>
              <div className="mapping-actions">
                <button
                  className="text-button"
                  type="button"
                  onClick={applyAutoMatch}
                  disabled={!source || !target}
                >
                  <Icon name="key" size={14} />
                  匹配主键
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={addMapping}
                  disabled={!source || !target}
                >
                  <Icon name="plus" size={14} />
                  添加映射
                </button>
              </div>
            </div>

            <div className="mapping-table-head">
              <span>源字段（外键）</span>
              <span />
              <span>目标字段（被引用键）</span>
              <span />
            </div>
            <div className="mapping-list">
              {draft.mappings.map((mapping, index) => (
                <div
                  className={`mapping-row${typeMismatchIndexes.has(index) ? " has-error" : ""}`}
                  key={`${index}-${mapping.sourceFieldId}-${mapping.targetFieldId}`}
                >
                  <FieldSelect
                    value={mapping.sourceFieldId}
                    fields={source?.fields || []}
                    missingName={mapping.sourceFieldName}
                    onChange={(value) => updateMapping(index, "source", value)}
                  />
                  <span className="mapping-arrow">→</span>
                  <FieldSelect
                    value={mapping.targetFieldId}
                    fields={target?.fields || []}
                    missingName={mapping.targetFieldName}
                    onChange={(value) => updateMapping(index, "target", value)}
                  />
                  <button
                    type="button"
                    className="icon-button icon-button--small"
                    title="删除映射"
                    onClick={() => removeMapping(index)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              ))}
              {draft.mappings.length === 0 && (
                <div className="mapping-empty">
                  选择两端实体后，至少添加一组字段映射。
                </div>
              )}
            </div>

            <label className="field-control relation-name-control">
              <span>关系名称 <em>可选</em></span>
              <input
                value={draft.name}
                placeholder="例如：客户订单"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
              />
            </label>
          </section>

          <div
            className={`validation-panel${validation.valid ? " is-valid" : " has-errors"}`}
            role="status"
          >
            <div className="validation-panel__title">
              <span className="validation-panel__icon">
                <Icon name={validation.valid ? "check" : "alert"} size={16} />
              </span>
              {validation.valid ? "校验通过" : `${validation.issues.length} 项需要修正`}
            </div>
            {validation.valid ? (
              <p>端点存在，字段映射完整且键类型一致，未发现重复关系。</p>
            ) : (
              <ul>
                {validation.issues.map((issue, index) => (
                  <li key={`${issue.code}-${index}`}>{issue.message}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <footer className="dialog-footer">
          <span className="dialog-footer__local">
            <Icon name="lock" size={14} />
            仅在本机浏览器校验
          </span>
          <div>
            <button className="button button--ghost" type="button" onClick={onClose}>
              取消
            </button>
            <button
              className="button button--primary"
              type="button"
              disabled={!validation.valid}
              onClick={save}
            >
              {isEditing ? "保存关系" : "创建关系"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
