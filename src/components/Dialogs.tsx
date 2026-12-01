import { useState, type FormEvent, type ReactNode } from 'react';
import { relationError } from '../causality';
import type {
  ChainNode,
  EvidenceState,
  NodeKind,
  RelationKind,
} from '../types';
import { RELATION_LABELS, truncate } from '../utils';
import { Icon, type IconName } from './Icon';

interface ModalShellProps {
  children: ReactNode;
  onClose: () => void;
  width?: number;
}

function ModalShell({ children, onClose, width = 540 }: ModalShellProps) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ width }} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}

export interface NewNodePayload {
  kind: NodeKind;
  title: string;
  description: string;
  occurredAt: string;
  evidenceSource: string;
  evidenceState: EvidenceState;
  evidenceLabel: string;
}

interface AddNodeDialogProps {
  onClose: () => void;
  onSubmit: (payload: NewNodePayload) => void;
}

const KIND_META: Record<
  NodeKind,
  { icon: IconName; title: string; detail: string }
> = {
  event: {
    icon: 'circle',
    title: '事件',
    detail: '已经发生的动作或状态',
  },
  evidence: {
    icon: 'database',
    title: '证据',
    detail: '可核验、可版本化的材料',
  },
  hypothesis: {
    icon: 'spark',
    title: '假设',
    detail: '等待证据确认的推断',
  },
};

export function AddNodeDialog({ onClose, onSubmit }: AddNodeDialogProps) {
  const [kind, setKind] = useState<NodeKind>('event');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState('2026-11-28T02:40');
  const [evidenceSource, setEvidenceSource] = useState('本地取证 / 待补充');
  const [evidenceLabel, setEvidenceLabel] = useState('v1 · 初次导入');
  const [evidenceState, setEvidenceState] = useState<EvidenceState>('draft');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      kind,
      title: title.trim(),
      description: description.trim() || '尚未补充说明。',
      occurredAt: occurredAt.length === 16 ? `${occurredAt}:00+08:00` : occurredAt,
      evidenceSource: evidenceSource.trim() || '本地材料',
      evidenceState,
      evidenceLabel: evidenceLabel.trim() || 'v1 · 初次导入',
    });
  };

  return (
    <ModalShell onClose={onClose} width={560}>
      <form onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="eyebrow">NEW NODE</span>
            <h2>添加链路节点</h2>
            <p>节点会立即保存到本地工作区，并参与自动校验。</p>
          </div>
          <button
            type="button"
            className="icon-button subtle"
            onClick={onClose}
            aria-label="关闭"
          >
            <Icon name="x" size={17} />
          </button>
        </div>
        <div className="kind-choice">
          {(Object.keys(KIND_META) as NodeKind[]).map((item) => {
            const meta = KIND_META[item];
            return (
              <button
                type="button"
                key={item}
                className={`kind-option ${item}${kind === item ? ' active' : ''}`}
                onClick={() => setKind(item)}
              >
                <span>
                  <Icon name={meta.icon} size={17} />
                </span>
                <strong>{meta.title}</strong>
                <small>{meta.detail}</small>
              </button>
            );
          })}
        </div>
        <div className="modal-fields">
          <label className="field">
            <span>节点标题</span>
            <input
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                kind === 'event'
                  ? '例如：下载压缩包'
                  : kind === 'evidence'
                    ? '例如：终端进程快照'
                    : '例如：账号被共享使用'
              }
            />
          </label>
          <label className="field">
            <span>说明</span>
            <textarea
              value={description}
              rows={2}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="记录来源、上下文或尚待验证的信息"
            />
          </label>
          <div className="field-grid">
            <label className="field">
              <span>{kind === 'evidence' ? '采集时间' : '时间标记'}</span>
              <input
                type="datetime-local"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.target.value)}
              />
            </label>
            {kind === 'evidence' && (
              <label className="field">
                <span>版本状态</span>
                <select
                  value={evidenceState}
                  onChange={(event) =>
                    setEvidenceState(event.target.value as EvidenceState)
                  }
                >
                  <option value="draft">草稿</option>
                  <option value="verified">已核验</option>
                  <option value="disputed">有争议</option>
                </select>
              </label>
            )}
          </div>
          {kind === 'evidence' && (
            <div className="field-grid">
              <label className="field">
                <span>版本标签</span>
                <input
                  value={evidenceLabel}
                  onChange={(event) => setEvidenceLabel(event.target.value)}
                />
              </label>
              <label className="field">
                <span>证据来源</span>
                <input
                  value={evidenceSource}
                  onChange={(event) => setEvidenceSource(event.target.value)}
                />
              </label>
            </div>
          )}
        </div>
        <div className="modal-note">
          <Icon name="info" size={14} />
          假设默认以待确认状态创建。只有显式切换后，系统才会检查“假设事实化”风险。
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="primary-button" disabled={!title.trim()}>
            <Icon name="plus" size={15} />
            添加节点
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface ConnectDialogProps {
  source: ChainNode;
  target: ChainNode;
  onClose: () => void;
  onConfirm: (relation: RelationKind) => void;
}

const RELATION_META: Record<
  RelationKind,
  { icon: IconName; detail: string }
> = {
  causes: {
    icon: 'arrow-right',
    detail: '原因必须先于结果，并需要两端证据支撑。',
  },
  supports: {
    icon: 'shield',
    detail: '由证据节点发起，为目标事件或假设提供依据。',
  },
  excludes: {
    icon: 'x',
    detail: '由证据或假设发起，用于排除冲突结论。',
  },
};

export function ConnectDialog({
  source,
  target,
  onClose,
  onConfirm,
}: ConnectDialogProps) {
  const options: RelationKind[] = ['causes', 'supports', 'excludes'];
  const firstValid =
    options.find((relation) => relationError(source, target, relation) === null) ??
    'causes';
  const [relation, setRelation] = useState<RelationKind>(firstValid);
  const error = relationError(source, target, relation);

  return (
    <ModalShell onClose={onClose} width={570}>
      <div className="modal-head">
        <div>
          <span className="eyebrow">NEW RELATION</span>
          <h2>建立因果关系</h2>
          <p>关系类型决定推理规则和证据依赖的传播方式。</p>
        </div>
        <button
          type="button"
          className="icon-button subtle"
          onClick={onClose}
          aria-label="关闭"
        >
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="connect-summary">
        <div className={`mini-node ${source.kind}`}>
          <small>{source.kind === 'event' ? '事件' : source.kind === 'evidence' ? '证据' : '假设'}</small>
          <strong>{truncate(source.title, 13)}</strong>
        </div>
        <span className="connect-arrow">
          <Icon name="arrow-right" size={18} />
        </span>
        <div className={`mini-node ${target.kind}`}>
          <small>{target.kind === 'event' ? '事件' : target.kind === 'evidence' ? '证据' : '假设'}</small>
          <strong>{truncate(target.title, 13)}</strong>
        </div>
      </div>
      <div className="relation-choice">
        {options.map((item) => {
          const message = relationError(source, target, item);
          return (
            <button
              type="button"
              key={item}
              disabled={Boolean(message)}
              className={`relation-option ${item}${
                relation === item ? ' active' : ''
              }`}
              onClick={() => setRelation(item)}
            >
              <span className="relation-option-icon">
                <Icon name={RELATION_META[item].icon} size={16} />
              </span>
              <span>
                <strong>{RELATION_LABELS[item]}</strong>
                <small>{message ?? RELATION_META[item].detail}</small>
              </span>
              <span className="relation-check">
                {relation === item && <Icon name="check" size={13} />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={Boolean(error)}
          onClick={() => onConfirm(relation)}
        >
          <Icon name="link" size={15} />
          建立连线
        </button>
      </div>
    </ModalShell>
  );
}

interface ConfirmDialogProps {
  title: string;
  detail: string;
  confirmLabel: string;
  impact?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  title,
  detail,
  confirmLabel,
  impact,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <ModalShell onClose={onClose} width={460}>
      <div className="confirm-icon">
        <Icon name="alert" size={24} />
      </div>
      <div className="confirm-copy">
        <span className="eyebrow">CONFIRM ACTION</span>
        <h2>{title}</h2>
        <p>{detail}</p>
        {impact && (
          <div className="confirm-impact">
            <strong>影响范围</strong>
            <span>{impact}</span>
          </div>
        )}
      </div>
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose}>
          取消
        </button>
        <button type="button" className="danger-solid" onClick={onConfirm}>
          <Icon name="trash" size={14} />
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
