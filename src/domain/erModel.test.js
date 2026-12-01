import { describe, expect, it } from "vitest";
import {
  entitySize,
  getFieldDependents,
  getPendingRelationships,
  relationshipSignature,
  validateRelationship,
} from "./erModel";
import { makeLargeSchema } from "./sampleData";

function field(id, name, type, primaryKey = false) {
  return { id, name, type, primaryKey, nullable: !primaryKey };
}

function entity(id, name, fields) {
  return {
    id,
    name,
    x: 0,
    y: 0,
    color: "#5b67d8",
    collapsed: false,
    fields,
    constraints: [],
  };
}

const tenantEntity = entity("tenant", "tenant_records", [
  field("tenant_a", "tenant_id", "UUID", true),
  field("tenant_no", "record_no", "INTEGER", true),
]);

const auditEntity = entity("audit", "audit_records", [
  field("audit_a", "tenant_id", "UUID", true),
  field("audit_no", "record_no", "INTEGER", true),
]);

const validComposite = {
  id: "rel_valid",
  name: "复合审计关系",
  sourceId: "audit",
  targetId: "tenant",
  cardinality: "1:1",
  mappings: [
    {
      sourceFieldId: "audit_a",
      targetFieldId: "tenant_a",
      sourceFieldName: "tenant_id",
      targetFieldName: "tenant_id",
    },
    {
      sourceFieldId: "audit_no",
      targetFieldId: "tenant_no",
      sourceFieldName: "record_no",
      targetFieldName: "record_no",
    },
  ],
};

describe("validateRelationship", () => {
  it("accepts a complete composite key mapping", () => {
    const result = validateRelationship(
      validComposite,
      [tenantEntity, auditEntity],
      [],
    );
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("reports missing endpoints immediately", () => {
    const result = validateRelationship(
      { ...validComposite, targetId: "deleted_table" },
      [tenantEntity, auditEntity],
      [],
    );
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("MISSING_ENDPOINT");
  });

  it("reports an unselected endpoint", () => {
    const result = validateRelationship(
      { ...validComposite, sourceId: "" },
      [tenantEntity, auditEntity],
      [],
    );
    expect(result.issues.map((issue) => issue.code)).toContain("MISSING_SOURCE");
  });

  it("reports key type mismatches", () => {
    const mismatchEntity = entity("audit", "audit_records", [
      field("audit_a", "tenant_id", "BIGINT", true),
      field("audit_no", "record_no", "INTEGER", true),
    ]);
    const result = validateRelationship(
      validComposite,
      [tenantEntity, mismatchEntity],
      [],
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.code === "TYPE_MISMATCH")).toBe(true);
  });

  it("reports an identical relationship as duplicate", () => {
    const result = validateRelationship(
      { ...validComposite, id: "rel_new" },
      [tenantEntity, auditEntity],
      [validComposite],
    );
    expect(result.issues.some((issue) => issue.code === "DUPLICATE_RELATION")).toBe(true);
  });

  it("treats a reverse relationship with equivalent mappings as duplicate", () => {
    const reverse = {
      ...validComposite,
      id: "rel_reverse",
      sourceId: "tenant",
      targetId: "audit",
      mappings: validComposite.mappings.map((mapping) => ({
        sourceFieldId: mapping.targetFieldId,
        targetFieldId: mapping.sourceFieldId,
        sourceFieldName: mapping.targetFieldName,
        targetFieldName: mapping.sourceFieldName,
      })),
    };
    const result = validateRelationship(
      reverse,
      [tenantEntity, auditEntity],
      [validComposite],
    );
    expect(result.issues.some((issue) => issue.code === "DUPLICATE_RELATION")).toBe(true);
  });

  it("reports duplicate field pairs", () => {
    const draft = {
      ...validComposite,
      mappings: [validComposite.mappings[0], validComposite.mappings[0]],
    };
    const result = validateRelationship(draft, [tenantEntity, auditEntity], []);
    expect(result.issues.some((issue) => issue.code === "DUPLICATE_MAPPING")).toBe(true);
  });
});

describe("relationship dependencies", () => {
  it("is stable regardless of composite mapping order", () => {
    const reordered = {
      ...validComposite,
      mappings: [...validComposite.mappings].reverse(),
    };
    expect(relationshipSignature(reordered)).toBe(
      relationshipSignature(validComposite),
    );
  });

  it("moves a relationship to pending after a mapped field is deleted", () => {
    const changedAudit = {
      ...auditEntity,
      fields: auditEntity.fields.filter((item) => item.id !== "audit_no"),
    };
    const pending = getPendingRelationships(
      [tenantEntity, changedAudit],
      [validComposite],
    );
    expect(pending).toHaveLength(1);
    expect(
      pending[0].issues.some(
        (issue) =>
          issue.code === "MISSING_FIELD" && issue.message.includes("record_no"),
      ),
    ).toBe(true);
  });

  it("finds every relationship that depends on a deleted field", () => {
    const secondRelationship = {
      ...validComposite,
      id: "rel_second",
      cardinality: "N:M",
    };
    const dependents = getFieldDependents(
      [tenantEntity, auditEntity],
      [validComposite, secondRelationship],
      "audit",
      "audit_no",
    );
    expect(dependents.map((relationship) => relationship.id)).toEqual([
      "rel_valid",
      "rel_second",
    ]);
  });
});

describe("large schema", () => {
  it("creates 500 searchable, collapsed entities", () => {
    const schema = makeLargeSchema(500);
    expect(schema.entities).toHaveLength(500);
    expect(schema.relationships).toHaveLength(499);
    expect(schema.entities.every((item) => item.collapsed)).toBe(true);
    expect(schema.entities[499].name).toBe("table_500");
    expect(entitySize(schema.entities[0]).height).toBe(64);
  });
});
