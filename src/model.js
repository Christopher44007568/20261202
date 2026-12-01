const normalize = (value = "") => value.toLocaleLowerCase("zh-CN").trim();

export function getGroupForConcept(groups, conceptId) {
  return groups.find((group) => group.memberIds.includes(conceptId)) ?? null;
}

export function getDisplayId(groups, conceptId) {
  return getGroupForConcept(groups, conceptId)?.id ?? conceptId;
}

export function expandGroupMemberIds(concepts, groups, displayId) {
  const group = groups.find((item) => item.id === displayId);
  if (group) return [...group.memberIds];
  return concepts.some((concept) => concept.id === displayId) ? [displayId] : [];
}

export function conceptMatches(concept, query) {
  const needle = normalize(query);
  if (!needle) return true;
  return [concept.name, concept.definition, ...concept.aliases].some((value) =>
    normalize(value).includes(needle),
  );
}

export function isConceptVisible(concept, selectedSources, query) {
  const sourceMatch = concept.sourceIds.some((sourceId) => selectedSources.has(sourceId));
  return sourceMatch && conceptMatches(concept, query);
}

function makeLog(type, payload) {
  return {
    id: `log-${payload.at}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    at: payload.at,
    groupId: payload.groupId,
    title: payload.title,
    detail: payload.detail,
    memberIds: payload.memberIds ?? [],
  };
}

export function mergeConcepts(state, concepts, targetMemberId, candidateMemberIds, now = Date.now()) {
  const targetGroup = getGroupForConcept(state.groups, targetMemberId);
  if (!targetGroup && !concepts.some((concept) => concept.id === targetMemberId)) {
    return state;
  }

  const targetIds = targetGroup?.memberIds ?? [targetMemberId];
  const candidateIds = candidateMemberIds.flatMap((id) => {
    const group = getGroupForConcept(state.groups, id);
    return group?.memberIds ?? [id];
  });
  const memberIds = [...new Set([...targetIds, ...candidateIds])].filter((id) =>
    concepts.some((concept) => concept.id === id),
  );
  if (memberIds.length < 2) return state;

  const touchedGroupIds = new Set(
    memberIds
      .map((id) => getGroupForConcept(state.groups, id)?.id)
      .filter(Boolean),
  );
  const mergedGroup = {
    id: targetGroup?.id ?? `g-${now}-${state.groups.length + 1}`,
    memberIds,
    canonicalId: targetGroup?.canonicalId ?? targetMemberId,
    createdAt: targetGroup?.createdAt ?? now,
    updatedAt: now,
  };
  const groups = [
    ...state.groups.filter((group) => !touchedGroupIds.has(group.id)),
    mergedGroup,
  ];
  const target = concepts.find((concept) => concept.id === mergedGroup.canonicalId);
  const memberNames = memberIds
    .map((id) => concepts.find((concept) => concept.id === id)?.name)
    .filter((name) => name && name !== target?.name);
  const log = makeLog("merge", {
    at: now,
    groupId: mergedGroup.id,
    title: `合并到「${target?.name ?? "概念"}」`,
    detail: `并入 ${memberNames.map((name) => `「${name}」`).join("、")}，来源与关系已保留`,
    memberIds,
  });

  return {
    ...state,
    groups,
    logs: [log, ...state.logs],
  };
}

export function splitMember(state, concepts, groupId, memberId, now = Date.now()) {
  const group = state.groups.find((item) => item.id === groupId);
  if (!group || !group.memberIds.includes(memberId)) return state;

  const memberName = concepts.find((concept) => concept.id === memberId)?.name ?? "概念";
  const remainingIds = group.memberIds.filter((id) => id !== memberId);
  const groups =
    remainingIds.length <= 1
      ? state.groups.filter((item) => item.id !== groupId)
      : state.groups.map((item) =>
          item.id === groupId
            ? {
                ...item,
                memberIds: remainingIds,
                canonicalId:
                  item.canonicalId === memberId ? remainingIds[0] : item.canonicalId,
                updatedAt: now,
              }
            : item,
        );
  const log = makeLog("split", {
    at: now,
    groupId,
    title: `拆出「${memberName}」`,
    detail: "原始定义、别名、来源和全部关系已恢复",
    memberIds: [memberId],
  });

  return { ...state, groups, logs: [log, ...state.logs] };
}

export function dissolveGroup(state, concepts, groupId, now = Date.now()) {
  const group = state.groups.find((item) => item.id === groupId);
  if (!group) return state;
  const names = group.memberIds
    .map((id) => concepts.find((concept) => concept.id === id)?.name)
    .filter(Boolean);
  const log = makeLog("split", {
    at: now,
    groupId,
    title: "拆分合并概念",
    detail: `${names.map((name) => `「${name}」`).join("、")} 已恢复为独立概念`,
    memberIds: group.memberIds,
  });

  return {
    ...state,
    groups: state.groups.filter((item) => item.id !== groupId),
    logs: [log, ...state.logs],
  };
}

export function projectGraph(concepts, relations, groups, selectedSources, query) {
  const visibleConceptIds = new Set(
    concepts
      .filter((concept) => isConceptVisible(concept, selectedSources, query))
      .map((concept) => concept.id),
  );
  const displayById = new Map();

  for (const concept of concepts) {
    const group = getGroupForConcept(groups, concept.id);
    if (!group || !group.memberIds.some((id) => visibleConceptIds.has(id))) continue;
    if (!displayById.has(group.id)) {
      const members = group.memberIds
        .map((id) => concepts.find((item) => item.id === id))
        .filter(Boolean);
      const canonical =
        members.find((item) => item.id === group.canonicalId) ?? members[0];
      const aliases = [
        ...canonical.aliases,
        ...members.flatMap((member) => [
          ...(member.id === canonical.id ? [] : [member.name]),
          ...member.aliases,
        ]),
      ].filter(
        (alias, index, list) =>
          alias !== canonical.name &&
          normalize(alias) !== normalize(canonical.name) &&
          list.findIndex((item) => normalize(item) === normalize(alias)) === index,
      );
      displayById.set(group.id, {
        id: group.id,
        kind: "group",
        groupId: group.id,
        title: canonical.name,
        aliases,
        sourceIds: [...new Set(members.flatMap((member) => member.sourceIds))],
        memberIds: members.map((member) => member.id),
        members,
        concept: canonical,
        x: canonical.x,
        y: canonical.y,
        searchMatched: members.some((member) =>
          conceptMatches(member, query),
        ),
      });
    }
  }

  for (const concept of concepts) {
    if (getGroupForConcept(groups, concept.id) || !visibleConceptIds.has(concept.id)) {
      continue;
    }
    displayById.set(concept.id, {
      id: concept.id,
      kind: "concept",
      groupId: null,
      title: concept.name,
      aliases: concept.aliases,
      sourceIds: concept.sourceIds,
      memberIds: [concept.id],
      members: [concept],
      concept,
      x: concept.x,
      y: concept.y,
      searchMatched: conceptMatches(concept, query),
    });
  }

  const edgeMap = new Map();
  for (const relation of relations) {
    const from = getDisplayId(groups, relation.from);
    const to = getDisplayId(groups, relation.to);
    if (from === to || !displayById.has(from) || !displayById.has(to)) continue;
    const key = `${from}|${to}|${relation.type}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        id: key,
        from,
        to,
        type: relation.type,
        relationIds: [],
      });
    }
    edgeMap.get(key).relationIds.push(relation.id);
  }

  return {
    nodes: [...displayById.values()],
    edges: [...edgeMap.values()],
    displayById,
    visibleConceptIds,
  };
}

export function getDisplayRelations(concepts, relations, groups, displayId) {
  const nodeGroup = groups.find((group) => group.id === displayId);
  const memberIds = new Set(
    nodeGroup?.memberIds ?? (concepts.some((item) => item.id === displayId) ? [displayId] : []),
  );
  if (memberIds.size === 0) return [];

  return relations
    .filter((relation) => memberIds.has(relation.from) || memberIds.has(relation.to))
    .map((relation) => {
      const otherId = memberIds.has(relation.from) ? relation.to : relation.from;
      const otherDisplayId = getDisplayId(groups, otherId);
      return {
        ...relation,
        direction: memberIds.has(relation.from) ? "out" : "in",
        otherDisplayId,
        internal: otherDisplayId === displayId,
      };
    });
}

export function buildSnapshot(concepts, relations, groups, logs, view) {
  return {
    format: "concept-atlas",
    version: 1,
    exportedAt: new Date().toISOString(),
    descriptions: {
      concepts: "底层概念从不因合并被删除",
      groups: "合并分组，仅影响展示与检索",
      relations: "完整底层关系，包括分组内部关系",
      logs: "本地操作历史",
    },
    view,
    concepts,
    relations,
    groups,
    logs,
  };
}
