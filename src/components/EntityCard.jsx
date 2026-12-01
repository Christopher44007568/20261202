import { memo } from "react";
import { entitySize, getCompositePrimaryKey } from "../domain/erModel";
import Icon from "./Icon";

function shortName(name, max = 22) {
  if (name.length <= max) return name;
  return `${name.slice(0, max - 1)}…`;
}

function EntityCard({
  entity,
  selected,
  foreignFieldIds,
  onSelect,
  onToggleCollapse,
  onPointerDown,
}) {
  const { width, height } = entitySize(entity);
  const primaryKeys = getCompositePrimaryKey(entity);
  const foreignIds = new Set(foreignFieldIds || []);

  return (
    <g
      className={`entity-card${selected ? " is-selected" : ""}`}
      transform={`translate(${entity.x} ${entity.y})`}
      data-entity-id={entity.id}
      onPointerDown={(event) => {
        onSelect(entity.id);
        onPointerDown(event, entity);
      }}
    >
      <rect
        className="entity-card__shadow"
        x="3"
        y="5"
        width={width}
        height={height}
        rx="10"
      />
      <rect
        className="entity-card__body"
        width={width}
        height={height}
        rx="10"
      />
      {selected && (
        <rect
          className="entity-card__selection"
          x="-1.5"
          y="-1.5"
          width={width + 3}
          height={height + 3}
          rx="11.5"
        />
      )}
      <rect
        className="entity-card__accent"
        width="5"
        height={height}
        rx="2.5"
        fill={entity.color}
      />
      <rect
        className="entity-card__header"
        x="5"
        width={width - 5}
        height="43"
        rx="8"
      />
      <g className="entity-card__grip" transform="translate(15 22)">
        <path d="M0-5v10M4-5v10M8-5v10" />
      </g>
      <text className="entity-card__title" x="34" y="27">
        {shortName(entity.name)}
      </text>
      {primaryKeys.length > 1 && (
        <g transform={`translate(${width - 74} 27)`}>
          <rect className="entity-card__tag-bg" x="-4" y="-9" width="31" height="17" rx="4" />
          <text className="entity-card__tag entity-card__tag--pk" x="11" y="3" textAnchor="middle">
            CPK
          </text>
        </g>
      )}
      <g
        className="entity-card__collapse"
        transform={`translate(${width - 31} 14)`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onToggleCollapse(entity.id);
        }}
      >
        <rect className="entity-card__icon-button" width="21" height="21" rx="5" />
        <g transform="translate(3.5 3.5)" className="entity-card__chevron">
          <Icon name={entity.collapsed ? "chevron" : "chevronDown"} size={14} />
        </g>
      </g>

      {entity.collapsed ? (
        <g className="entity-card__collapsed">
          <text x="18" y="59">
            {entity.fields.length} 个字段 · {primaryKeys.length} 个主键
          </text>
          <text x={width - 14} y="59" textAnchor="end">
            {entity.constraints?.length
              ? `${entity.constraints.length} 个约束`
              : "已折叠"}
          </text>
        </g>
      ) : (
        <g transform="translate(0 43)">
          {entity.fields.map((field, index) => {
            const isForeignKey = foreignIds.has(field.id);
            return (
              <g
                className="entity-field"
                key={field.id}
                transform={`translate(0 ${index * 31})`}
              >
                <line
                  className="entity-field__rule"
                  x1="12"
                  x2={width - 12}
                  y1="0"
                  y2="0"
                />
                {field.primaryKey ? (
                  <g className="entity-field__key" transform="translate(13 8)">
                    <Icon name="key" size={13} />
                  </g>
                ) : (
                  <circle className="entity-field__dot" cx="19" cy="15.5" r="2" />
                )}
                <text
                  className={`entity-field__name${field.primaryKey ? " is-pk" : ""}`}
                  x="31"
                  y="19"
                >
                  {shortName(field.name, 18)}
                </text>
                {isForeignKey && (
                  <g transform="translate(141 6)">
                    <rect className="entity-field__badge-bg" width="20" height="15" rx="3" />
                    <text className="entity-field__badge" x="10" y="11" textAnchor="middle">
                      FK
                    </text>
                  </g>
                )}
                <text
                  className="entity-field__type"
                  x={width - 13}
                  y="19"
                  textAnchor="end"
                >
                  {shortName(field.type, 18)}
                </text>
              </g>
            );
          })}
          {entity.fields.length === 0 && (
            <text className="entity-card__empty" x="16" y="25">
              暂无字段，请在右侧添加
            </text>
          )}
        </g>
      )}

      <circle className="entity-port" cx="0" cy="25" r="3.5" />
      <circle className="entity-port" cx={width} cy="25" r="3.5" />
    </g>
  );
}

export default memo(EntityCard);
