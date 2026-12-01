import { makeId } from "./erModel";
import { makeDemoSchema } from "./sampleData";

export const STORAGE_KEY = "atlas-er.schema.v1";

export function loadStoredSchema() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeDemoSchema();
    return normalizeSchema(JSON.parse(raw));
  } catch {
    return makeDemoSchema();
  }
}

export function saveStoredSchema(schema) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        entities: schema.entities,
        relationships: schema.relationships,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function normalizeSchema(value) {
  if (!value || !Array.isArray(value.entities) || !Array.isArray(value.relationships)) {
    throw new Error("文件缺少 entities 或 relationships 数组。");
  }

  const entities = value.entities.map((entity, entityIndex) => {
    if (!entity || typeof entity.name !== "string") {
      throw new Error(`第 ${entityIndex + 1} 个实体缺少名称。`);
    }
    const fields = Array.isArray(entity.fields)
      ? entity.fields.map((field) => ({
          id: field.id || makeId("field"),
          name: String(field.name || "unnamed"),
          type: String(field.type || "VARCHAR(255)"),
          primaryKey: Boolean(field.primaryKey),
          nullable: field.nullable !== false,
        }))
      : [];

    return {
      id: entity.id || makeId("entity"),
      name: entity.name,
      x: Number.isFinite(entity.x) ? entity.x : 100 + (entityIndex % 4) * 300,
      y: Number.isFinite(entity.y) ? entity.y : 100 + Math.floor(entityIndex / 4) * 240,
      color: entity.color || "#5b67d8",
      collapsed: Boolean(entity.collapsed),
      fields,
      constraints: Array.isArray(entity.constraints)
        ? entity.constraints.map((constraint) => ({
            id: constraint.id || makeId("constraint"),
            name: constraint.name || "unique_constraint",
            type: "UNIQUE",
            fieldIds: Array.isArray(constraint.fieldIds) ? constraint.fieldIds : [],
          }))
        : [],
    };
  });

  const entityIds = new Set(entities.map((entity) => entity.id));
  const relationships = value.relationships.map((relationship, index) => ({
    id: relationship.id || makeId("rel"),
    name: relationship.name || "",
    sourceId: relationship.sourceId || "",
    targetId: relationship.targetId || "",
    cardinality: ["1:1", "1:N", "N:M"].includes(relationship.cardinality)
      ? relationship.cardinality
      : "1:N",
    mappings: Array.isArray(relationship.mappings)
      ? relationship.mappings.map((mapping) => ({
          sourceFieldId: mapping.sourceFieldId || "",
          targetFieldId: mapping.targetFieldId || "",
          sourceFieldName: mapping.sourceFieldName || "",
          targetFieldName: mapping.targetFieldName || "",
        }))
      : [],
    _importIndex: index,
  }));

  if (!entityIds.size && relationships.length) {
    throw new Error("关系存在但文件中没有实体。");
  }

  return {
    entities,
    relationships: relationships.map(({ _importIndex, ...relationship }) => relationship),
  };
}

export function exportSchema(schema) {
  const payload = JSON.stringify(
    {
      format: "atlas-er",
      version: 1,
      exportedAt: new Date().toISOString(),
      entities: schema.entities,
      relationships: schema.relationships,
    },
    null,
    2,
  );
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `atlas-er-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
