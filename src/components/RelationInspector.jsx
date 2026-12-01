import {
  getEntityMap,
  getField,
  getRelationshipIssues,
  getRelationshipLabel,
} from "../domain/erModel";
import Icon from "./Icon";

export default function RelationInspector({
  relationship,
  entities,
  onEdit,
  onDelete,
  onSelectEntity,
}) {
  const entityMap = getEntityMap(entities);
  const source = entityMap.get(relationship.sourceId);
  const target = entityMap.get(relationship.targetId);
  const issues = getRelationshipIssues(relationship, entities);
  const pending = issues.length > 0;

  return (
    <aside className="inspector">
      <div className="inspector__top">
        <div className="eyebrow">
          <Icon name="relation" size={13} />
          关系检查器
        </div>
        <div className="relation-inspector__title">
          <span className={`status-orb${pending ? " is-pending" : ""}`} />
          <div>
            <h2>{getRelationshipLabel(relationship, entityMap)}</h2>
            <span>
              {relationship.cardinality} · {relationship.mappings.length} 组字段映射
            </span>
          </div>
        </div>
        <div className={`status-banner${pending ? " is-pending" : " is-valid"}`}>
          <Icon name={pending ? "alert" : "check"} size={15} />
          <div>
            <strong>{pending ? "待处理" : "有效关系"}</strong>
            <span>
              {pending
                ? "依赖字段或端点缺失，关系已保留在待处理清单。"
                : "端点与键类型检查通过。"}
            </span>
          </div>
        </div>
      </div>

      <div className="inspector__scroll">
        {pending && (
          <section className="inspector-section inspector-section--issues">
            <div className="inspector-section__head">
              <h3>校验问题</h3>
              <span className="count-badge count-badge--danger">{issues.length}</span>
            </div>
            <ul className="issue-list">
              {issues.map((issue, index) => (
                <li key={`${issue.code}-${index}`}>
                  <span>{index + 1}</span>
                  {issue.message}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>端点</h3>
          </div>
          <div className="endpoint-cards">
            <button
              className={`endpoint-card${source ? "" : " is-missing"}`}
              type="button"
              disabled={!source}
              onClick={() => source && onSelectEntity(source.id)}
            >
              <span className="eyebrow">源实体 · 外键侧</span>
              <strong>{source?.name || "实体已删除"}</strong>
              <small>{source ? `${source.fields.length} 个字段` : relationship.sourceId}</small>
            </button>
            <span className="endpoint-card__arrow">→</span>
            <button
              className={`endpoint-card${target ? "" : " is-missing"}`}
              type="button"
              disabled={!target}
              onClick={() => target && onSelectEntity(target.id)}
            >
              <span className="eyebrow">目标实体 · 被引用侧</span>
              <strong>{target?.name || "实体已删除"}</strong>
              <small>{target ? `${target.fields.length} 个字段` : relationship.targetId}</small>
            </button>
          </div>
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>字段映射</h3>
            <span className="count-badge">{relationship.mappings.length}</span>
          </div>
          <div className="mapping-readout">
            {relationship.mappings.map((mapping, index) => {
              const sourceField = getField(source, mapping.sourceFieldId);
              const targetField = getField(target, mapping.targetFieldId);
              const mismatch =
                sourceField &&
                targetField &&
                sourceField.type !== targetField.type;
              return (
                <div
                  className={`mapping-readout__row${mismatch || !sourceField || !targetField ? " has-error" : ""}`}
                  key={`${mapping.sourceFieldId}-${mapping.targetFieldId}-${index}`}
                >
                  <div>
                    <strong>{sourceField?.name || mapping.sourceFieldName || "缺失字段"}</strong>
                    <span>{sourceField?.type || "已删除"}</span>
                  </div>
                  <span className="mapping-readout__arrow">→</span>
                  <div>
                    <strong>{targetField?.name || mapping.targetFieldName || "缺失字段"}</strong>
                    <span>{targetField?.type || "已删除"}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="composite-note">
            <Icon name="info" size={15} />
            {relationship.mappings.length > 1
              ? `复合外键约束由 ${relationship.mappings.length} 组字段共同组成。`
              : "单字段外键约束。添加多组映射可组成复合外键。"}
          </div>
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>基数</h3>
          </div>
          <div className="cardinality-readout">
            <span>{relationship.cardinality}</span>
            <div>
              <strong>
                {relationship.cardinality === "1:1"
                  ? "一对一"
                  : relationship.cardinality === "N:M"
                    ? "多对多"
                    : "一对多"}
              </strong>
              <small>关系类型会随项目一起保存在本地浏览器。</small>
            </div>
          </div>
        </section>
      </div>

      <div className="inspector__footer inspector__footer--split">
        <button className="danger-text-button" type="button" onClick={() => onDelete(relationship.id)}>
          <Icon name="trash" size={14} />
          删除
        </button>
        <button className="button button--primary button--small" type="button" onClick={onEdit}>
          <Icon name="relation" size={14} />
          {pending ? "修复关系" : "编辑关系"}
        </button>
      </div>
    </aside>
  );
}

export function OverviewInspector({
  entities,
  relationships,
  pending,
  onLoadLarge,
  onNewEntity,
  onNewRelationship,
}) {
  const missingPk = entities.filter(
    (entity) => !entity.fields.some((field) => field.primaryKey),
  ).length;
  const compositePk = entities.filter(
    (entity) => entity.fields.filter((field) => field.primaryKey).length > 1,
  ).length;
  const totalFields = entities.reduce((sum, entity) => sum + entity.fields.length, 0);

  return (
    <aside className="inspector overview-inspector">
      <div className="inspector__top overview-hero">
        <span className="overview-hero__mark">
          <Icon name="layers" size={22} />
        </span>
        <div>
          <div className="eyebrow">工作区概览</div>
          <h2>数据模型健康度</h2>
          <p>所有编辑与校验均在浏览器本地完成。</p>
        </div>
      </div>
      <div className="inspector__scroll">
        <div className="overview-stats">
          <div>
            <strong>{entities.length}</strong>
            <span>实体</span>
          </div>
          <div>
            <strong>{relationships.length}</strong>
            <span>关系</span>
          </div>
          <div className={pending.length ? "is-alert" : ""}>
            <strong>{pending.length}</strong>
            <span>待处理</span>
          </div>
          <div>
            <strong>{totalFields}</strong>
            <span>字段</span>
          </div>
        </div>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>快捷操作</h3>
          </div>
          <div className="quick-actions">
            <button type="button" onClick={onNewEntity}>
              <span><Icon name="table" size={16} /></span>
              <div><strong>新建实体</strong><small>从空白表开始</small></div>
              <Icon name="chevron" size={15} />
            </button>
            <button type="button" onClick={onNewRelationship}>
              <span><Icon name="relation" size={16} /></span>
              <div><strong>创建关系</strong><small>定义外键与基数</small></div>
              <Icon name="chevron" size={15} />
            </button>
            <button type="button" onClick={onLoadLarge}>
              <span><Icon name="layers" size={16} /></span>
              <div><strong>500 表演示</strong><small>验证搜索与折叠性能</small></div>
              <Icon name="chevron" size={15} />
            </button>
          </div>
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>约束检查</h3>
          </div>
          <div className="health-list">
            <div className={missingPk ? "has-warning" : ""}>
              <span>{missingPk ? "!" : "✓"}</span>
              <div>
                <strong>{missingPk ? `${missingPk} 个实体缺少主键` : "所有实体均有主键"}</strong>
                <small>主键用于建立可靠的键映射。</small>
              </div>
            </div>
            <div>
              <span>✓</span>
              <div>
                <strong>{compositePk} 个复合主键</strong>
                <small>多字段主键会自动标记为 CPK。</small>
              </div>
            </div>
            <div className={pending.length ? "has-warning" : ""}>
              <span>{pending.length ? "!" : "✓"}</span>
              <div>
                <strong>
                  {pending.length
                    ? `${pending.length} 个关系等待修复`
                    : "关系依赖完整"}
                </strong>
                <small>删除字段后，关联关系会自动转入待处理。</small>
              </div>
            </div>
          </div>
        </section>

        <section className="inspector-section">
          <div className="inspector-section__head">
            <h3>图例</h3>
          </div>
          <div className="legend-list">
            <span><i className="legend-key">PK</i> 主键</span>
            <span><i className="legend-fk">FK</i> 外键</span>
            <span><i className="legend-line legend-line--one">1:1</i> 一对一</span>
            <span><i className="legend-line legend-line--many">N:M</i> 多对多</span>
            <span><i className="legend-line legend-line--pending" /> 待处理关系</span>
          </div>
        </section>
      </div>
      <div className="overview-local">
        <Icon name="lock" size={15} />
        <div>
          <strong>本地优先</strong>
          <span>无远程服务，无模型调用，数据仅保存在此浏览器。</span>
        </div>
      </div>
    </aside>
  );
}
