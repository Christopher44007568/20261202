import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  entitySize,
  getEntityMap,
  getRelationshipLabel,
} from "../domain/erModel";
import EntityCard from "./EntityCard";
import Icon from "./Icon";

const MIN_ZOOM = 0.16;
const MAX_ZOOM = 1.8;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getForeignFieldMap(relationships) {
  const map = new Map();
  relationships.forEach((relationship) => {
    if (!map.has(relationship.sourceId)) map.set(relationship.sourceId, []);
    relationship.mappings.forEach((mapping) => {
      if (mapping.sourceFieldId) {
        map.get(relationship.sourceId).push(mapping.sourceFieldId);
      }
    });
  });
  return map;
}

function getBounds(entities) {
  if (!entities.length) return { minX: 0, minY: 0, maxX: 800, maxY: 500 };
  return entities.reduce(
    (bounds, entity) => {
      const size = entitySize(entity);
      return {
        minX: Math.min(bounds.minX, entity.x),
        minY: Math.min(bounds.minY, entity.y),
        maxX: Math.max(bounds.maxX, entity.x + size.width),
        maxY: Math.max(bounds.maxY, entity.y + size.height),
      };
    },
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

function edgeGeometry(source, target) {
  const sourceSize = entitySize(source);
  const targetSize = entitySize(target);
  const sourceCenter = source.x + sourceSize.width / 2;
  const targetCenter = target.x + targetSize.width / 2;
  const horizontal = Math.abs(targetCenter - sourceCenter) > 24;

  if (horizontal) {
    const rightward = targetCenter >= sourceCenter;
    const sx = rightward ? source.x + sourceSize.width : source.x;
    const tx = rightward ? target.x : target.x + targetSize.width;
    const sy = source.y + 24;
    const ty = target.y + 24;
    const bend = Math.max(54, Math.abs(tx - sx) * 0.42);
    return {
      path: `M ${sx} ${sy} C ${sx + (rightward ? bend : -bend)} ${sy}, ${tx - (rightward ? bend : -bend)} ${ty}, ${tx} ${ty}`,
      sx,
      sy,
      tx,
      ty,
      labelX: (sx + tx) / 2,
      labelY: (sy + ty) / 2 - 8,
    };
  }

  const downward = target.y >= source.y;
  const sx = source.x + sourceSize.width / 2;
  const tx = target.x + targetSize.width / 2;
  const sy = downward ? source.y + sourceSize.height : source.y;
  const ty = downward ? target.y : target.y + targetSize.height;
  const bend = Math.max(46, Math.abs(ty - sy) * 0.42);
  return {
    path: `M ${sx} ${sy} C ${sx} ${sy + (downward ? bend : -bend)}, ${tx} ${ty - (downward ? bend : -bend)}, ${tx} ${ty}`,
    sx,
    sy,
    tx,
    ty,
    labelX: (sx + tx) / 2 + 10,
    labelY: (sy + ty) / 2,
  };
}

function RelationEdge({
  relationship,
  source,
  target,
  selected,
  pending,
  label,
  showName,
  onSelect,
}) {
  const geometry = edgeGeometry(source, target);
  const statusClass = pending
    ? " is-pending"
    : selected
      ? " is-selected"
      : "";
  const cardinalityWidth = relationship.cardinality.length * 7 + 16;

  return (
    <g
      className={`relation-edge${statusClass}`}
      data-relationship-id={relationship.id}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(relationship.id);
      }}
    >
      <title>
        {label} · {relationship.cardinality}
        {pending ? " · 待处理" : ""}
      </title>
      <path className="relation-edge__hit" d={geometry.path} />
      <path className="relation-edge__line" d={geometry.path} />
      <circle className="relation-edge__endpoint" cx={geometry.sx} cy={geometry.sy} r="3.4" />
      <circle className="relation-edge__endpoint" cx={geometry.tx} cy={geometry.ty} r="3.4" />
      <g transform={`translate(${geometry.labelX} ${geometry.labelY})`}>
        {showName && (
          <g transform="translate(0 -18)">
            <rect
              className="relation-label__name-bg"
              x={Math.max(80, label.length * 6.3) * -0.5}
              y="-10"
              width={Math.max(80, label.length * 6.3)}
              height="18"
              rx="5"
            />
            <text className="relation-label__name" textAnchor="middle" y="3">
              {label.length > 26 ? `${label.slice(0, 25)}…` : label}
            </text>
          </g>
        )}
        <rect
          className="relation-label__cardinality-bg"
          x={-cardinalityWidth / 2}
          y="-9"
          width={cardinalityWidth}
          height="18"
          rx="9"
        />
        <text className="relation-label__cardinality" textAnchor="middle" y="3">
          {relationship.cardinality}
        </text>
        {pending && <circle className="relation-label__alert" cx={cardinalityWidth / 2 + 6} cy="-3" r="4" />}
      </g>
    </g>
  );
}

export default function DiagramCanvas({
  entities,
  visibleEntities,
  relationships,
  selectedEntityId,
  selectedRelationshipId,
  pendingIds,
  resetToken,
  focusRequest,
  searchToken,
  onSelectEntity,
  onSelectRelationship,
  onToggleCollapse,
  onMoveEntity,
  emptyMessage,
}) {
  const containerRef = useRef(null);
  const [size, setSize] = useState({ width: 900, height: 620 });
  const [view, setView] = useState({ x: 40, y: 40, scale: 1 });
  const viewRef = useRef(view);
  const dragRef = useRef(null);
  const panRef = useRef(null);
  const lastResetRef = useRef(null);
  const previousSearchRef = useRef(searchToken);

  viewRef.current = view;

  const entityMap = useMemo(() => getEntityMap(entities), [entities]);
  const foreignMap = useMemo(
    () => getForeignFieldMap(relationships),
    [relationships],
  );
  const visibleIds = useMemo(
    () => new Set(visibleEntities.map((entity) => entity.id)),
    [visibleEntities],
  );
  const pendingSet = useMemo(() => new Set(pendingIds), [pendingIds]);

  const fitAll = useCallback(
    (targets = visibleEntities) => {
      if (!targets.length || !size.width || !size.height) return;
      const bounds = getBounds(targets);
      const padding = 64;
      const worldWidth = Math.max(280, bounds.maxX - bounds.minX);
      const worldHeight = Math.max(160, bounds.maxY - bounds.minY);
      const scale = clamp(
        Math.min(
          (size.width - padding * 2) / worldWidth,
          (size.height - padding * 2) / worldHeight,
        ),
        MIN_ZOOM,
        1.25,
      );
      setView({
        scale,
        x: (size.width - worldWidth * scale) / 2 - bounds.minX * scale,
        y: (size.height - worldHeight * scale) / 2 - bounds.minY * scale,
      });
    },
    [size.height, size.width, visibleEntities],
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const token = `${resetToken}:${size.width}:${size.height}`;
    if (lastResetRef.current === token || !size.width) return;
    lastResetRef.current = token;
    fitAll(entities);
  }, [entities, fitAll, resetToken, size.height, size.width]);

  useEffect(() => {
    if (!size.width) return;
    if (searchToken) {
      if (visibleEntities.length > 0 && visibleEntities.length <= 80) {
        fitAll(visibleEntities);
      }
    } else if (previousSearchRef.current) {
      fitAll(entities);
    }
    previousSearchRef.current = searchToken;
    // Search transitions should fit once, not after every drag or collapse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchToken]);

  useEffect(() => {
    if (!focusRequest?.id || !size.width) return;
    const entity = entityMap.get(focusRequest.id);
    if (!entity) return;
    const entitySizeValue = entitySize(entity);
    const scale = clamp(Math.max(viewRef.current.scale, 0.76), 0.76, 1.1);
    setView({
      scale,
      x: size.width / 2 - (entity.x + entitySizeValue.width / 2) * scale,
      y: size.height / 2 - (entity.y + entitySizeValue.height / 2) * scale,
    });
  }, [entityMap, focusRequest, size.width]);

  useEffect(() => {
    function handlePointerMove(event) {
      if (dragRef.current) {
        const drag = dragRef.current;
        const deltaX = (event.clientX - drag.clientX) / viewRef.current.scale;
        const deltaY = (event.clientY - drag.clientY) / viewRef.current.scale;
        if (Math.abs(deltaX) + Math.abs(deltaY) > 1) {
          drag.moved = true;
          onMoveEntity(
            drag.entityId,
            Math.round(drag.originX + deltaX),
            Math.round(drag.originY + deltaY),
          );
        }
        return;
      }
      if (panRef.current) {
        const pan = panRef.current;
        setView((current) => ({
          ...current,
          x: pan.originX + event.clientX - pan.clientX,
          y: pan.originY + event.clientY - pan.clientY,
        }));
      }
    }

    function handlePointerUp() {
      dragRef.current = null;
      panRef.current = null;
      document.body.classList.remove("is-dragging");
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onMoveEntity]);

  const handleCardPointerDown = useCallback((event, entity) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    dragRef.current = {
      entityId: entity.id,
      clientX: event.clientX,
      clientY: event.clientY,
      originX: entity.x,
      originY: entity.y,
      moved: false,
    };
    document.body.classList.add("is-dragging");
  }, []);

  function handleCanvasPointerDown(event) {
    if (event.button !== 0) return;
    panRef.current = {
      clientX: event.clientX,
      clientY: event.clientY,
      originX: view.x,
      originY: view.y,
    };
    document.body.classList.add("is-dragging");
  }

  function handleWheel(event) {
    event.preventDefault();
    const rect = containerRef.current.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const current = viewRef.current;
    const nextScale = clamp(
      current.scale * Math.exp(-event.deltaY * 0.0014),
      MIN_ZOOM,
      MAX_ZOOM,
    );
    const worldX = (pointerX - current.x) / current.scale;
    const worldY = (pointerY - current.y) / current.scale;
    setView({
      scale: nextScale,
      x: pointerX - worldX * nextScale,
      y: pointerY - worldY * nextScale,
    });
  }

  function zoomBy(multiplier) {
    const nextScale = clamp(view.scale * multiplier, MIN_ZOOM, MAX_ZOOM);
    const centerX = size.width / 2;
    const centerY = size.height / 2;
    const worldX = (centerX - view.x) / view.scale;
    const worldY = (centerY - view.y) / view.scale;
    setView({
      scale: nextScale,
      x: centerX - worldX * nextScale,
      y: centerY - worldY * nextScale,
    });
  }

  const visibleRelationships = relationships.filter(
    (relationship) =>
      visibleIds.has(relationship.sourceId) &&
      visibleIds.has(relationship.targetId) &&
      entityMap.has(relationship.sourceId) &&
      entityMap.has(relationship.targetId),
  );
  const showNames = view.scale > 0.58 || visibleRelationships.length <= 12;

  return (
    <div className="diagram-canvas" ref={containerRef}>
      <svg
        className="diagram-svg"
        width="100%"
        height="100%"
        viewBox={`0 0 ${size.width} ${size.height}`}
        onPointerDown={handleCanvasPointerDown}
        onWheel={handleWheel}
        aria-label="实体关系图画布"
      >
        <defs>
          <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1.2" cy="1.2" r="1.05" className="canvas-dot" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dot-grid)" />

        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <g className="relations-layer">
            {visibleRelationships.map((relationship) => {
              const source = entityMap.get(relationship.sourceId);
              const target = entityMap.get(relationship.targetId);
              return (
                <RelationEdge
                  key={relationship.id}
                  relationship={relationship}
                  source={source}
                  target={target}
                  selected={selectedRelationshipId === relationship.id}
                  pending={pendingSet.has(relationship.id)}
                  label={getRelationshipLabel(relationship, entityMap)}
                  showName={showNames}
                  onSelect={onSelectRelationship}
                />
              );
            })}
          </g>
          <g className="entities-layer">
            {visibleEntities.map((entity) => (
              <EntityCard
                key={entity.id}
                entity={entity}
                selected={selectedEntityId === entity.id}
                foreignFieldIds={foreignMap.get(entity.id)}
                onSelect={onSelectEntity}
                onToggleCollapse={onToggleCollapse}
                onPointerDown={handleCardPointerDown}
              />
            ))}
          </g>
        </g>
      </svg>

      {visibleEntities.length === 0 && (
        <div className="canvas-empty">
          <div className="canvas-empty__icon">
            <Icon name="search" size={22} />
          </div>
          <strong>{emptyMessage || "没有匹配的实体"}</strong>
          <span>尝试更短的关键词，或新建一个实体。</span>
        </div>
      )}

      <div className="zoom-controls" onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" onClick={() => zoomBy(0.84)} title="缩小">
          <Icon name="zoomOut" size={16} />
        </button>
        <span>{Math.round(view.scale * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.19)} title="放大">
          <Icon name="zoomIn" size={16} />
        </button>
        <button type="button" onClick={() => fitAll(visibleEntities)} title="适应画布">
          <Icon name="fit" size={16} />
        </button>
      </div>
    </div>
  );
}
