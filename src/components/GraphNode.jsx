import { CATEGORIES, SOURCES } from "../data";
import { NODE_SIZE, truncateText } from "../graphGeometry";

function GraphNode({ node, selected, onSelect }) {
  const category = CATEGORIES[node.concept.category];
  const left = node.x - NODE_SIZE.width / 2;
  const top = node.y - NODE_SIZE.height / 2;
  const aliasText = node.aliases.length
    ? truncateText(node.aliases.slice(0, 2).join(" · "), 19)
    : "暂无别名";
  const sourceObjects = node.sourceIds
    .map((sourceId) => SOURCES.find((source) => source.id === sourceId))
    .filter(Boolean);
  const isGroup = node.kind === "group";

  const activate = () => onSelect(node.id);
  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate();
    }
  };

  return (
    <g
      aria-label={`${node.title}${isGroup ? `，合并 ${node.memberIds.length} 个概念` : ""}`}
      className={`graph-node${selected ? " is-selected" : ""}`}
      onClick={activate}
      onKeyDown={handleKeyDown}
      role="button"
      style={{
        "--category-color": category.color,
        "--category-tint": category.tint,
      }}
      tabIndex="0"
      transform={`translate(${left} ${top})`}
    >
      {isGroup && (
        <>
          <rect
            className="node-stack node-stack-back"
            height={NODE_SIZE.height}
            rx="16"
            width={NODE_SIZE.width}
            x="8"
            y="7"
          />
          <rect
            className="node-stack node-stack-mid"
            height={NODE_SIZE.height}
            rx="16"
            width={NODE_SIZE.width}
            x="4"
            y="3.5"
          />
        </>
      )}
      <rect
        className="node-surface"
        filter="url(#node-shadow)"
        height={NODE_SIZE.height}
        rx="16"
        width={NODE_SIZE.width}
      />
      <rect
        className="node-accent"
        height={64}
        rx="2"
        width="4"
        x="1"
        y="10"
      />

      <text className="node-category" x="17" y="20">
        {category.label}
      </text>
      {isGroup ? (
        <g className="node-group-badge" transform={`translate(${NODE_SIZE.width - 58} 10)`}>
          <rect height="18" rx="9" width="48" />
          <text textAnchor="middle" x="24" y="12.5">
            合并 {node.memberIds.length}
          </text>
        </g>
      ) : (
        <circle
          className="node-category-dot"
          cx={NODE_SIZE.width - 18}
          cy="16"
          r="3"
        />
      )}

      <text className="node-title" x="17" y="43">
        {truncateText(node.title, 10)}
      </text>
      <text className="node-alias" x="17" y="61">
        {aliasText}
      </text>

      <g className="node-source-dots" transform="translate(17 73)">
        {sourceObjects.slice(0, 4).map((source, index) => (
          <circle
            cx={index * 10}
            cy="0"
            fill={source.color}
            key={source.id}
            r="2.8"
          />
        ))}
        {sourceObjects.length > 4 && (
          <text x={sourceObjects.length > 4 ? 36 : 18} y="3.5">
            +{sourceObjects.length - 4}
          </text>
        )}
      </g>
      <text
        className="node-source-label"
        textAnchor="end"
        x={NODE_SIZE.width - 16}
        y="76"
      >
        {node.sourceIds.length} 个来源
      </text>
    </g>
  );
}

export default GraphNode;
