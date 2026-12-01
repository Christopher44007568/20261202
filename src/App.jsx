import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createEntity,
  createField,
  createRelationship,
  getEntityMap,
  getFieldDependents,
  getPendingRelationships,
  getRelationshipLabel,
  makeId,
} from "./domain/erModel";
import { makeDemoSchema, makeLargeSchema } from "./domain/sampleData";
import {
  exportSchema,
  loadStoredSchema,
  normalizeSchema,
  saveStoredSchema,
} from "./domain/storage";
import DiagramCanvas from "./components/DiagramCanvas";
import EntityInspector from "./components/EntityInspector";
import Icon from "./components/Icon";
import RelationshipDialog from "./components/RelationshipDialog";
import RelationInspector, { OverviewInspector } from "./components/RelationInspector";
import Sidebar from "./components/Sidebar";

function uniqueEntityName(entities) {
  let index = entities.length + 1;
  let name = `table_${String(index).padStart(2, "0")}`;
  const names = new Set(entities.map((entity) => entity.name.toLowerCase()));
  while (names.has(name.toLowerCase())) {
    index += 1;
    name = `table_${String(index).padStart(2, "0")}`;
  }
  return name;
}

function nextEntityPosition(entities) {
  const index = entities.length;
  return {
    x: 120 + (index % 4) * 310,
    y: 110 + Math.floor(index / 4) * 270,
  };
}

function searchMatchesEntity(entity, query) {
  if (!query) return true;
  const haystack = [
    entity.name,
    ...entity.fields.map((field) => field.name),
    ...entity.fields.map((field) => field.type),
    ...(entity.constraints || []).map((constraint) => constraint.name),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function searchMatchesRelationship(relationship, entityMap, query) {
  if (!query) return true;
  const source = entityMap.get(relationship.sourceId);
  const target = entityMap.get(relationship.targetId);
  const haystack = [
    relationship.name,
    relationship.cardinality,
    source?.name,
    target?.name,
    getRelationshipLabel(relationship, entityMap),
    ...relationship.mappings.flatMap((mapping) => [
      mapping.sourceFieldName,
      mapping.targetFieldName,
    ]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function useDebouncedStorage(schema) {
  const firstRender = useRef(true);
  const [saveState, setSaveState] = useState("saved");

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return undefined;
    }
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      const saved = saveStoredSchema(schema);
      setSaveState(saved ? "saved" : "error");
    }, 320);
    return () => window.clearTimeout(timer);
  }, [schema]);

  return saveState;
}

export default function App() {
  const [schema, setSchema] = useState(loadStoredSchema);
  const [selectedEntityId, setSelectedEntityId] = useState(null);
  const [selectedRelationshipId, setSelectedRelationshipId] = useState(null);
  const [sidebarTab, setSidebarTab] = useState("entities");
  const [searchQuery, setSearchQuery] = useState("");
  const [resetToken, setResetToken] = useState(1);
  const [focusRequest, setFocusRequest] = useState(null);
  const [relationshipDialog, setRelationshipDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const importInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const toastTimerRef = useRef(null);
  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase());
  const saveState = useDebouncedStorage(schema);

  const entityMap = useMemo(() => getEntityMap(schema.entities), [schema.entities]);
  const pending = useMemo(
    () => getPendingRelationships(schema.entities, schema.relationships),
    [schema.entities, schema.relationships],
  );
  const pendingIds = useMemo(
    () => pending.map((entry) => entry.relationship.id),
    [pending],
  );
  const visibleEntities = useMemo(
    () => schema.entities.filter((entity) => searchMatchesEntity(entity, deferredQuery)),
    [deferredQuery, schema.entities],
  );
  const visibleRelationships = useMemo(
    () =>
      schema.relationships.filter((relationship) =>
        searchMatchesRelationship(relationship, entityMap, deferredQuery),
      ),
    [deferredQuery, entityMap, schema.relationships],
  );
  const selectedEntity = entityMap.get(selectedEntityId);
  const selectedRelationship = schema.relationships.find(
    (relationship) => relationship.id === selectedRelationshipId,
  );

  const notify = useCallback((message, action) => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, action });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4800);
  }, []);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      if (event.key === "Escape" && !relationshipDialog) {
        setSelectedEntityId(null);
        setSelectedRelationshipId(null);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [relationshipDialog]);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const focusEntity = useCallback((entityId) => {
    if (!entityId) return;
    setSelectedEntityId(entityId);
    setSelectedRelationshipId(null);
    setFocusRequest({ id: entityId, nonce: Date.now() });
  }, []);

  const selectEntity = useCallback(
    (entityId) => {
      setSelectedEntityId(entityId);
      setSelectedRelationshipId(null);
    },
    [],
  );

  const selectRelationship = useCallback((relationshipId) => {
    setSelectedRelationshipId(relationshipId);
    setSelectedEntityId(null);
  }, []);

  const toggleCollapse = useCallback((entityId) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId
          ? { ...entity, collapsed: !entity.collapsed }
          : entity,
      ),
    }));
  }, []);

  const moveEntity = useCallback((entityId, x, y) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId ? { ...entity, x, y } : entity,
      ),
    }));
  }, []);

  const updateEntity = useCallback((entityId, patch) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId ? { ...entity, ...patch } : entity,
      ),
    }));
  }, []);

  const updateField = useCallback((entityId, fieldId, patch) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId
          ? {
              ...entity,
              fields: entity.fields.map((field) =>
                field.id === fieldId ? { ...field, ...patch } : field,
              ),
            }
          : entity,
      ),
    }));
  }, []);

  const addEntity = useCallback(() => {
    const name = uniqueEntityName(schema.entities);
    const position = nextEntityPosition(schema.entities);
    const entity = createEntity({
      name,
      x: position.x,
      y: position.y,
      index: schema.entities.length,
    });
    setSchema((current) => ({
      ...current,
      entities: [...current.entities, entity],
    }));
    setSelectedEntityId(entity.id);
    setSelectedRelationshipId(null);
    setSidebarTab("entities");
    setFocusRequest({ id: entity.id, nonce: Date.now() });
    notify("已创建新实体");
  }, [notify, schema.entities]);

  const addField = useCallback(
    (entityId) => {
      const entity = entityMap.get(entityId);
      if (!entity) return;
      const existing = new Set(entity.fields.map((field) => field.name));
      let index = entity.fields.length + 1;
      let name = `column_${index}`;
      while (existing.has(name)) {
        index += 1;
        name = `column_${index}`;
      }
      setSchema((current) => ({
        ...current,
        entities: current.entities.map((item) =>
          item.id === entityId
            ? {
                ...item,
                fields: [
                  ...item.fields,
                  createField({ name, type: "VARCHAR(255)", nullable: true }),
                ],
              }
            : item,
        ),
      }));
    },
    [entityMap],
  );

  const deleteField = useCallback(
    (entityId, fieldId) => {
      const entity = entityMap.get(entityId);
      const field = entity?.fields.find((item) => item.id === fieldId);
      const dependents = getFieldDependents(
        schema.entities,
        schema.relationships,
        entityId,
        fieldId,
      );
      setSchema((current) => ({
        ...current,
        entities: current.entities.map((item) =>
          item.id === entityId
            ? {
                ...item,
                fields: item.fields.filter((candidate) => candidate.id !== fieldId),
                constraints: (item.constraints || [])
                  .map((constraint) => ({
                    ...constraint,
                    fieldIds: constraint.fieldIds.filter((id) => id !== fieldId),
                  }))
                  .filter((constraint) => constraint.fieldIds.length > 0),
              }
            : item,
        ),
      }));
      if (dependents.length) {
        setSidebarTab("pending");
        setSelectedEntityId(entityId);
        setSelectedRelationshipId(null);
        notify(
          `已删除字段 ${field?.name || ""}，${dependents.length} 个关系进入待处理`,
          { label: "查看待处理", onClick: () => setSidebarTab("pending") },
        );
      } else {
        notify(`已删除字段 ${field?.name || ""}`);
      }
    },
    [entityMap, notify, schema.entities, schema.relationships],
  );

  const deleteEntity = useCallback(
    (entityId) => {
      const entity = entityMap.get(entityId);
      const dependents = schema.relationships.filter(
        (relationship) =>
          relationship.sourceId === entityId || relationship.targetId === entityId,
      );
      setSchema((current) => ({
        ...current,
        entities: current.entities.filter((item) => item.id !== entityId),
      }));
      setSelectedEntityId(null);
      setSelectedRelationshipId(null);
      if (dependents.length) {
        setSidebarTab("pending");
        notify(
          `已删除实体 ${entity?.name || ""}，${dependents.length} 个关系进入待处理`,
          { label: "查看待处理", onClick: () => setSidebarTab("pending") },
        );
      } else {
        notify(`已删除实体 ${entity?.name || ""}`);
      }
    },
    [entityMap, notify, schema.relationships],
  );

  const addConstraint = useCallback((entityId, constraint) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId
          ? {
              ...entity,
              constraints: [
                ...(entity.constraints || []),
                { ...constraint, id: makeId("constraint") },
              ],
            }
          : entity,
      ),
    }));
  }, []);

  const removeConstraint = useCallback((entityId, constraintId) => {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) =>
        entity.id === entityId
          ? {
              ...entity,
              constraints: (entity.constraints || []).filter(
                (constraint) => constraint.id !== constraintId,
              ),
            }
          : entity,
      ),
    }));
  }, []);

  const openNewRelationship = useCallback(() => {
    setRelationshipDialog({
      mode: "new",
      relationship: createRelationship({
        sourceId: selectedEntityId || "",
        cardinality: "1:1",
      }),
    });
  }, [selectedEntityId]);

  const openEditRelationship = useCallback((relationship) => {
    setRelationshipDialog({ mode: "edit", relationship });
  }, []);

  const saveRelationship = useCallback(
    (relationship) => {
      setSchema((current) => {
        const exists = current.relationships.some((item) => item.id === relationship.id);
        return {
          ...current,
          relationships: exists
            ? current.relationships.map((item) =>
                item.id === relationship.id ? relationship : item,
              )
            : [...current.relationships, relationship],
        };
      });
      setSelectedRelationshipId(relationship.id);
      setSelectedEntityId(null);
      setRelationshipDialog(null);
      const savedEntityMap = getEntityMap(schema.entities);
      notify(
        `关系「${getRelationshipLabel(relationship, savedEntityMap)}」已保存并完成校验`,
      );
    },
    [notify, schema.entities],
  );

  const deleteRelationship = useCallback(
    (relationshipId) => {
      const relationship = schema.relationships.find((item) => item.id === relationshipId);
      setSchema((current) => ({
        ...current,
        relationships: current.relationships.filter((item) => item.id !== relationshipId),
      }));
      if (selectedRelationshipId === relationshipId) {
        setSelectedRelationshipId(null);
      }
      notify(
        `已删除关系「${relationship?.name || relationshipId}」`,
        undefined,
      );
    },
    [notify, schema.relationships, selectedRelationshipId],
  );

  const replaceSchema = useCallback(
    (nextSchema, message) => {
      setSchema(nextSchema);
      setSelectedEntityId(null);
      setSelectedRelationshipId(null);
      setSearchQuery("");
      setSidebarTab("entities");
      setResetToken((token) => token + 1);
      notify(message);
    },
    [notify],
  );

  const loadLargeSchema = useCallback(() => {
    replaceSchema(makeLargeSchema(500), "已加载 500 张表；搜索和折叠保持可用");
  }, [replaceSchema]);

  const resetDemo = useCallback(() => {
    replaceSchema(makeDemoSchema(), "已恢复示例数据");
  }, [replaceSchema]);

  async function importSchemaFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const imported = normalizeSchema(JSON.parse(text));
      replaceSchema(imported, `已导入 ${imported.entities.length} 个实体`);
    } catch (error) {
      notify(`导入失败：${error.message}`);
    }
  }

  function handleSearchKeyDown(event) {
    if (event.key === "Enter") {
      const immediateMatches = schema.entities.filter((entity) =>
        searchMatchesEntity(entity, searchQuery.trim().toLowerCase()),
      );
      if (immediateMatches.length) {
        focusEntity(immediateMatches[0].id);
      }
    }
  }

  function collapseAll() {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) => ({ ...entity, collapsed: true })),
    }));
  }

  function expandAll() {
    setSchema((current) => ({
      ...current,
      entities: current.entities.map((entity) => ({ ...entity, collapsed: false })),
    }));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <div>
            <strong>Atlas ER</strong>
            <span>LOCAL</span>
          </div>
        </div>
        <div className="project-chip">
          <span className="project-chip__dot" />
          commerce_core
          <Icon name="chevronDown" size={13} />
        </div>
        <label className="global-search">
          <Icon name="search" size={17} />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="搜索实体、字段或关系…"
            aria-label="搜索实体、字段或关系"
          />
          {searchQuery ? (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchQuery("")}
              title="清除搜索"
            >
              <Icon name="x" size={14} />
            </button>
          ) : (
            <kbd>{navigator.platform?.includes("Mac") ? "⌘ K" : "Ctrl K"}</kbd>
          )}
        </label>
        <div className="topbar-actions">
          <span className={`save-state save-state--${saveState}`}>
            <span />
            {saveState === "saving" ? "保存中" : saveState === "error" ? "保存失败" : "已保存"}
          </span>
          <div className="topbar-divider" />
          <input
            ref={importInputRef}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            onChange={importSchemaFile}
          />
          <button
            className="icon-button"
            type="button"
            title="导入 JSON"
            onClick={() => importInputRef.current?.click()}
          >
            <Icon name="upload" size={17} />
          </button>
          <button
            className="icon-button"
            type="button"
            title="导出 JSON"
            onClick={() => {
              exportSchema(schema);
              notify("模型已导出为本地 JSON 文件");
            }}
          >
            <Icon name="download" size={17} />
          </button>
          <button
            className="icon-button"
            type="button"
            title="恢复示例数据"
            onClick={resetDemo}
          >
            <Icon name="reset" size={17} />
          </button>
          <button className="button button--ghost button--compact" type="button" onClick={openNewRelationship}>
            <Icon name="relation" size={15} />
            新建关系
          </button>
          <button className="button button--primary button--compact" type="button" onClick={addEntity}>
            <Icon name="plus" size={15} />
            新建实体
          </button>
        </div>
      </header>

      <main className="workspace">
        <Sidebar
          activeTab={sidebarTab}
          onTabChange={setSidebarTab}
          entities={schema.entities}
          visibleEntities={visibleEntities}
          relationships={schema.relationships}
          visibleRelationships={visibleRelationships}
          pending={pending}
          selectedEntityId={selectedEntityId}
          selectedRelationshipId={selectedRelationshipId}
          hasSearch={Boolean(deferredQuery)}
          onSelectEntity={focusEntity}
          onToggleCollapse={toggleCollapse}
          onSelectRelationship={selectRelationship}
          onAddEntity={addEntity}
          onNewRelationship={openNewRelationship}
          onEditPending={openEditRelationship}
          onDeleteRelationship={deleteRelationship}
          onLoadLarge={loadLargeSchema}
        />

        <section className="canvas-shell">
          <div className="canvas-toolbar">
            <div className="canvas-breadcrumb">
              <span>public</span>
              <Icon name="chevron" size={12} />
              <strong>model</strong>
              <span className="canvas-count">
                {schema.entities.length} 张表
              </span>
            </div>
            <div className="canvas-status">
              <span className="canvas-status__valid">
                <i />
                {schema.relationships.length - pending.length} 个有效关系
              </span>
              {pending.length > 0 && (
                <button
                  className="canvas-status__pending"
                  type="button"
                  onClick={() => setSidebarTab("pending")}
                >
                  <i />
                  {pending.length} 个待处理
                </button>
              )}
            </div>
            <div className="canvas-actions">
              <button type="button" onClick={collapseAll} title="折叠所有实体">
                <Icon name="collapse" size={15} />
                全部折叠
              </button>
              <button type="button" onClick={expandAll} title="展开所有实体">
                <Icon name="expand" size={15} />
                全部展开
              </button>
            </div>
          </div>

          <div className="canvas-stage">
            <DiagramCanvas
              entities={schema.entities}
              visibleEntities={visibleEntities}
              relationships={schema.relationships}
              selectedEntityId={selectedEntityId}
              selectedRelationshipId={selectedRelationshipId}
              pendingIds={pendingIds}
              resetToken={resetToken}
              focusRequest={focusRequest}
              searchToken={deferredQuery}
              onSelectEntity={selectEntity}
              onSelectRelationship={selectRelationship}
              onToggleCollapse={toggleCollapse}
              onMoveEntity={moveEntity}
              emptyMessage={
                deferredQuery
                  ? `未找到与“${searchQuery.trim()}”匹配的实体`
                  : "当前工作区没有实体"
              }
            />
            <div className="canvas-hint">
              <span><Icon name="drag" size={13} /> 拖动画布</span>
              <span><Icon name="zoomIn" size={13} /> 滚轮缩放</span>
              <span className="canvas-hint__relation"><i /> 关系可点击</span>
            </div>
          </div>
        </section>

        {selectedRelationship ? (
          <RelationInspector
            key={selectedRelationship.id}
            relationship={selectedRelationship}
            entities={schema.entities}
            onEdit={() => openEditRelationship(selectedRelationship)}
            onDelete={deleteRelationship}
            onSelectEntity={focusEntity}
          />
        ) : selectedEntity ? (
          <EntityInspector
            key={selectedEntity.id}
            entity={selectedEntity}
            entities={schema.entities}
            relationships={schema.relationships}
            onUpdateEntity={(patch) => updateEntity(selectedEntity.id, patch)}
            onUpdateField={(fieldId, patch) =>
              updateField(selectedEntity.id, fieldId, patch)
            }
            onDeleteField={deleteField}
            onAddField={() => addField(selectedEntity.id)}
            onDeleteEntity={deleteEntity}
            onToggleCollapse={toggleCollapse}
            onAddConstraint={addConstraint}
            onRemoveConstraint={removeConstraint}
            onOpenNewRelationship={openNewRelationship}
            onSelectRelationship={selectRelationship}
          />
        ) : (
          <OverviewInspector
            entities={schema.entities}
            relationships={schema.relationships}
            pending={pending}
            onLoadLarge={loadLargeSchema}
            onNewEntity={addEntity}
            onNewRelationship={openNewRelationship}
          />
        )}
      </main>

      {relationshipDialog && (
        <RelationshipDialog
          key={`${relationshipDialog.mode}-${relationshipDialog.relationship.id}`}
          initialRelationship={relationshipDialog.relationship}
          mode={relationshipDialog.mode}
          entities={schema.entities}
          relationships={schema.relationships}
          onClose={() => setRelationshipDialog(null)}
          onSave={saveRelationship}
        />
      )}

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span className="toast__icon">
            <Icon name="check" size={15} />
          </span>
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action.onClick();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button className="toast__close" type="button" onClick={() => setToast(null)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
