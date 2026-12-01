export const FIELD_TYPES = [
  "UUID",
  "BIGINT",
  "INTEGER",
  "SMALLINT",
  "VARCHAR(64)",
  "VARCHAR(255)",
  "TEXT",
  "BOOLEAN",
  "TIMESTAMP",
  "DATE",
  "DECIMAL(10,2)",
  "JSONB",
  "BLOB",
];

export const CARDINALITIES = [
  { value: "1:1", label: "一对一", hint: "两侧各一条记录" },
  { value: "1:N", label: "一对多", hint: "源记录对应多条目标记录" },
  { value: "N:M", label: "多对多", hint: "两侧均可对应多条记录" },
];

export const COLORS = [
  "#5b67d8",
  "#2f8f83",
  "#d57b38",
  "#b25fa7",
  "#3278b8",
  "#b85c5c",
  "#63754a",
];

let fallbackId = 0;

export function makeId(prefix = "id") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  fallbackId += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackId}`;
}

export function slugifyName(name, fallback = "record") {
  const slug = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || fallback;
}

export function createField(overrides = {}) {
  return {
    id: makeId("field"),
    name: "new_field",
    type: "VARCHAR(255)",
    primaryKey: false,
    nullable: true,
    ...overrides,
  };
}

export function createEntity(overrides = {}) {
  const name = overrides.name || "new_table";
  return {
    id: makeId("entity"),
    name,
    x: 80 + (overrides.index || 0) * 40,
    y: 80 + (overrides.index || 0) * 30,
    color: COLORS[(overrides.index || 0) % COLORS.length],
    collapsed: false,
    fields: [
      createField({
        name: "id",
        type: "UUID",
        primaryKey: true,
        nullable: false,
      }),
      createField({ name: "name", type: "VARCHAR(255)" }),
    ],
    constraints: [],
    ...overrides,
  };
}

export function createRelationship(overrides = {}) {
  return {
    id: makeId("rel"),
    name: "",
    sourceId: "",
    targetId: "",
    cardinality: "1:N",
    mappings: [],
    ...overrides,
  };
}

export function getEntityMap(entities) {
  return new Map(entities.map((entity) => [entity.id, entity]));
}

export function getField(entity, fieldId) {
  return entity?.fields?.find((field) => field.id === fieldId);
}

function mappingLabel(mapping, side) {
  return mapping?.[`${side}FieldName`] || mapping?.[`${side}FieldId`] || "未知字段";
}

export function relationshipSignature(relationship) {
  const first = relationship.sourceId || "";
  const second = relationship.targetId || "";
  const swap = first.localeCompare(second) > 0;
  const endpoints = swap ? [second, first] : [first, second];
  const mappings = (relationship.mappings || [])
    .map((mapping) => {
      const pair = swap
        ? [mapping.targetFieldId || "", mapping.sourceFieldId || ""]
        : [mapping.sourceFieldId || "", mapping.targetFieldId || ""];
      return pair.join("→");
    })
    .sort();

  return [
    endpoints[0],
    endpoints[1],
    relationship.cardinality,
    mappings.join("|"),
  ].join("::");
}

export function validateRelationship(draft, entities, relationships, excludeId) {
  const issues = [];
  const entityMap = getEntityMap(entities);
  const source = entityMap.get(draft.sourceId);
  const target = entityMap.get(draft.targetId);

  if (!draft.sourceId) {
    issues.push({
      code: "MISSING_SOURCE",
      message: "请选择关系的源实体。",
    });
  } else if (!source) {
    issues.push({
      code: "MISSING_ENDPOINT",
      message: "源实体不存在或已被删除。",
    });
  }

  if (!draft.targetId) {
    issues.push({
      code: "MISSING_TARGET",
      message: "请选择关系的目标实体。",
    });
  } else if (!target) {
    issues.push({
      code: "MISSING_ENDPOINT",
      message: "目标实体不存在或已被删除。",
    });
  }

  if (!Array.isArray(draft.mappings) || draft.mappings.length === 0) {
    issues.push({
      code: "MISSING_MAPPING",
      message: "至少需要一组字段映射来定义外键约束。",
    });
  }

  const seenPairs = new Set();
  (draft.mappings || []).forEach((mapping, index) => {
    const sourceField = getField(source, mapping.sourceFieldId);
    const targetField = getField(target, mapping.targetFieldId);
    const prefix = `映射 ${index + 1}`;

    if (!mapping.sourceFieldId) {
      issues.push({
        code: "MISSING_FIELD",
        message: `${prefix}：请选择源字段。`,
        mappingIndex: index,
        side: "source",
      });
    } else if (!sourceField) {
      issues.push({
        code: "MISSING_FIELD",
        message: `${prefix}：源字段「${mappingLabel(mapping, "source")}」已不存在。`,
        mappingIndex: index,
        side: "source",
      });
    }

    if (!mapping.targetFieldId) {
      issues.push({
        code: "MISSING_FIELD",
        message: `${prefix}：请选择目标字段。`,
        mappingIndex: index,
        side: "target",
      });
    } else if (!targetField) {
      issues.push({
        code: "MISSING_FIELD",
        message: `${prefix}：目标字段「${mappingLabel(mapping, "target")}」已不存在。`,
        mappingIndex: index,
        side: "target",
      });
    }

    if (sourceField && targetField && sourceField.type !== targetField.type) {
      issues.push({
        code: "TYPE_MISMATCH",
        message: `${prefix}：键类型不匹配（${sourceField.name} 为 ${sourceField.type}，${targetField.name} 为 ${targetField.type}）。`,
        mappingIndex: index,
      });
    }

    if (mapping.sourceFieldId && mapping.targetFieldId) {
      const pair = `${mapping.sourceFieldId}→${mapping.targetFieldId}`;
      if (seenPairs.has(pair)) {
        issues.push({
          code: "DUPLICATE_MAPPING",
          message: `${prefix}：字段映射重复。`,
          mappingIndex: index,
        });
      }
      seenPairs.add(pair);
    }
  });

  if (
    draft.sourceId &&
    draft.targetId &&
    draft.sourceId === draft.targetId &&
    (draft.mappings || []).some(
      (mapping) => mapping.sourceFieldId === mapping.targetFieldId,
    )
  ) {
    issues.push({
      code: "INVALID_SELF_MAPPING",
      message: "自关联不能把字段映射到自身。",
    });
  }

  const signature = relationshipSignature(draft);
  const duplicate = relationships.find(
    (relationship) =>
      relationship.id !== excludeId &&
      relationshipSignature(relationship) === signature,
  );
  if (duplicate && draft.sourceId && draft.targetId && draft.mappings?.length) {
    issues.push({
      code: "DUPLICATE_RELATION",
      message: `重复关系：已有「${duplicate.name || `${source?.name || "?"} ↔ ${target?.name || "?"}`}」使用相同的端点和字段映射。`,
      duplicateId: duplicate.id,
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    signature,
  };
}

export function getRelationshipDependencies(relationship) {
  return {
    entityIds: [relationship.sourceId, relationship.targetId].filter(Boolean),
    fieldIds: (relationship.mappings || []).flatMap((mapping) =>
      [mapping.sourceFieldId, mapping.targetFieldId].filter(Boolean),
    ),
  };
}

export function inspectRelationship(relationship, entities, relationships) {
  const result = validateRelationship(relationship, entities, relationships, relationship.id);
  return {
    status: result.valid ? "active" : "pending",
    issues: result.issues,
  };
}

export function getRelationshipIssues(relationship, entities) {
  return validateRelationship(relationship, entities, [relationship], relationship.id)
    .issues;
}

export function getPendingRelationships(entities, relationships) {
  return relationships.flatMap((relationship) => {
    const issues = getRelationshipIssues(relationship, entities);
    return issues.length > 0 ? [{ relationship, issues }] : [];
  });
}

export function getFieldDependents(entities, relationships, entityId, fieldId) {
  return relationships.filter((relationship) =>
    (relationship.mappings || []).some(
      (mapping) =>
        (relationship.sourceId === entityId && mapping.sourceFieldId === fieldId) ||
        (relationship.targetId === entityId && mapping.targetFieldId === fieldId),
    ),
  );
}

export function getCompositePrimaryKey(entity) {
  return (entity?.fields || []).filter((field) => field.primaryKey);
}

export function getForeignFieldIds(entities, relationships, entityId) {
  const ids = new Set();
  relationships.forEach((relationship) => {
    if (relationship.sourceId === entityId) {
      relationship.mappings.forEach((mapping) => {
        if (mapping.sourceFieldId) ids.add(mapping.sourceFieldId);
      });
    }
  });
  return ids;
}

export function getEntityRelationships(relationships, entityId) {
  return relationships.filter(
    (relationship) =>
      relationship.sourceId === entityId || relationship.targetId === entityId,
  );
}

export function getRelationshipLabel(relationship, entityMap) {
  if (relationship.name?.trim()) return relationship.name.trim();
  const source = entityMap.get(relationship.sourceId);
  const target = entityMap.get(relationship.targetId);
  return `${source?.name || "缺失实体"} → ${target?.name || "缺失实体"}`;
}

export function entitySize(entity) {
  const rowHeight = 31;
  return {
    width: 256,
    height: entity.collapsed ? 64 : 49 + (entity.fields?.length || 0) * rowHeight + 6,
  };
}

export function entityNameExists(entities, name, excludeId) {
  const normalized = String(name || "").trim().toLowerCase();
  return entities.some(
    (entity) =>
      entity.id !== excludeId && String(entity.name).toLowerCase() === normalized,
  );
}

export function fieldNameExists(entity, name, excludeId) {
  const normalized = String(name || "").trim().toLowerCase();
  return (entity?.fields || []).some(
    (field) =>
      field.id !== excludeId && String(field.name).toLowerCase() === normalized,
  );
}
