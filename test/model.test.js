import test from "node:test";
import assert from "node:assert/strict";
import { CONCEPTS, RELATIONS, SOURCES } from "../src/data.js";
import {
  buildSnapshot,
  dissolveGroup,
  getDisplayId,
  getDisplayRelations,
  mergeConcepts,
  projectGraph,
  splitMember,
} from "../src/model.js";

const allSources = new Set(SOURCES.map((source) => source.id));
const emptyState = { groups: [], logs: [] };

function edgeRelationIds(graph) {
  return graph.edges.flatMap((edge) => edge.relationIds).sort();
}

test("合并保留全部底层关系与来源，并在投影中去掉组内自关系", () => {
  const merged = mergeConcepts(
    emptyState,
    CONCEPTS,
    "c-supervised",
    ["c-supervised-alt"],
    1000,
  );
  const graph = projectGraph(CONCEPTS, RELATIONS, merged.groups, allSources, "");
  const group = graph.displayById.get(merged.groups[0].id);

  assert.equal(merged.groups.length, 1);
  assert.deepEqual(group.memberIds.sort(), ["c-supervised", "c-supervised-alt"]);
  assert.ok(group.aliases.includes("有监督学习"));
  assert.ok(group.sourceIds.includes("src-notes"));
  assert.equal(graph.edges.some((edge) => edge.from === edge.to), false);
  assert.equal(
    getDisplayId(merged.groups, "c-supervised"),
    getDisplayId(merged.groups, "c-supervised-alt"),
  );
  assert.equal(edgeRelationIds(graph).includes("r-09"), false);
  assert.equal(edgeRelationIds(graph).length, RELATIONS.length - 1);
});

test("拆分合并会恢复原关系，且不产生自关系或丢失历史", () => {
  const merged = mergeConcepts(
    emptyState,
    CONCEPTS,
    "c-nn",
    ["c-nn-alt"],
    2000,
  );
  const split = dissolveGroup(merged, CONCEPTS, merged.groups[0].id, 3000);
  const graph = projectGraph(CONCEPTS, RELATIONS, split.groups, allSources, "");

  assert.deepEqual(edgeRelationIds(graph), RELATIONS.map((relation) => relation.id).sort());
  assert.equal(graph.nodes.length, CONCEPTS.length);
  assert.equal(graph.edges.some((edge) => edge.from === edge.to), false);
  assert.deepEqual(split.logs.map((log) => log.type), ["split", "merge"]);
});

test("从多人合并组拆出成员后其余分组和外部关系仍完整", () => {
  let state = mergeConcepts(
    emptyState,
    CONCEPTS,
    "c-ml",
    ["c-supervised", "c-unsupervised"],
    4000,
  );
  state = splitMember(state, CONCEPTS, state.groups[0].id, "c-supervised", 5000);
  const graph = projectGraph(CONCEPTS, RELATIONS, state.groups, allSources, "");
  const remainingGroup = state.groups[0];

  assert.deepEqual(remainingGroup.memberIds.sort(), ["c-ml", "c-unsupervised"]);
  assert.equal(graph.edges.some((edge) => edge.from === edge.to), false);
  assert.equal(state.logs[0].type, "split");
  assert.equal(state.logs[1].type, "merge");
  assert.equal(CONCEPTS.length, 15);
  assert.ok(
    getDisplayRelations(CONCEPTS, RELATIONS, state.groups, remainingGroup.id).length > 0,
  );
});

test("来源筛选只影响视图，底层来源和关系数量不变", () => {
  const bookOnly = new Set(["src-book"]);
  const graph = projectGraph(CONCEPTS, RELATIONS, [], bookOnly, "");
  const snapshot = buildSnapshot(CONCEPTS, RELATIONS, [], [], {
    selectedSources: [...bookOnly],
  });

  assert.ok(graph.nodes.length > 0);
  assert.equal(graph.nodes.some((node) => node.id === "c-cluster"), false);
  assert.equal(snapshot.concepts.length, CONCEPTS.length);
  assert.equal(snapshot.relations.length, RELATIONS.length);
  assert.equal(
    snapshot.concepts.find((concept) => concept.id === "c-ml").sourceIds.length,
    3,
  );
});
