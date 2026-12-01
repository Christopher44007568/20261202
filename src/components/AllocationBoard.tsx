import { useMemo, useState } from 'react';
import { quotaStatuses } from '../core/quota';
import type { Sample, Stratum } from '../core/types';
import { store, useAppState } from '../state/useStore';

interface DragPayload {
  sampleId: string;
}

export function AllocationBoard(): JSX.Element {
  const state = useAppState();
  const [forceOverride, setForceOverride] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const strataStatus = useMemo(
    () => quotaStatuses(state.strata, state.samples),
    [state.strata, state.samples],
  );
  const activeInvestigators = state.investigators.filter((item) => item.active);

  function handleDrop(investigatorId: string, stratumId: string, event: React.DragEvent): void {
    event.preventDefault();
    setDragOver(null);
    const raw = event.dataTransfer.getData('application/json');
    if (!raw) return;
    const payload = JSON.parse(raw) as DragPayload;
    const sample = state.samples.find((item) => item.id === payload.sampleId);
    if (!sample || sample.stratumId !== stratumId) return;
    store.assign(payload.sampleId, investigatorId, forceOverride);
  }

  if (!state.strata.length || !activeInvestigators.length) {
    return (
      <div className="empty-hint">
        请先到「基础数据」标签页创建分层与调查员，或重置为演示数据。
      </div>
    );
  }

  return (
    <div className="board">
      <div className="board-toolbar">
        <label className="toggle">
          <input
            type="checkbox"
            checked={forceOverride}
            onChange={(event) => setForceOverride(event.target.checked)}
          />
          允许配额已满时强制分配（会标记超额，冲突仍会被拦截）
        </label>
        <p className="hint">
          拖拽样本卡片到调查员列即可重排；被其他标签页锁定或已归属他人的样本会被拒绝并记录冲突。
        </p>
      </div>

      {state.strata.map((stratum) => {
        const status = strataStatus.find((item) => item.stratum.id === stratum.id);
        const stratumSamples = state.samples.filter((sample) => sample.stratumId === stratum.id);
        return (
          <StratumSection
            key={stratum.id}
            stratum={stratum}
            samples={stratumSamples}
            assigned={status?.assigned ?? 0}
            remaining={status?.remaining ?? 0}
            exceeded={status?.exceeded ?? false}
            investigatorIds={activeInvestigators.map((item) => item.id)}
            dragOver={dragOver}
            setDragOver={setDragOver}
            onDrop={handleDrop}
          />
        );
      })}
    </div>
  );
}

interface SectionProps {
  stratum: Stratum;
  samples: Sample[];
  assigned: number;
  remaining: number;
  exceeded: boolean;
  investigatorIds: string[];
  dragOver: string | null;
  setDragOver: (key: string | null) => void;
  onDrop: (investigatorId: string, stratumId: string, event: React.DragEvent) => void;
}

function StratumSection(props: SectionProps): JSX.Element {
  const { stratum, samples, assigned, remaining, exceeded, investigatorIds, dragOver, setDragOver, onDrop } = props;
  const state = useAppState();
  const unassigned = samples.filter(
    (sample) => sample.status === 'unassigned' || sample.status === 'pending',
  );

  return (
    <section className={`stratum-section ${exceeded ? 'exceeded' : ''}`}>
      <header className="stratum-header">
        <h2>{stratum.name}</h2>
        <span className={`quota-chip ${exceeded ? 'chip-danger' : remaining === 0 ? 'chip-warn' : ''}`}>
          配额 {stratum.quota} · 已分配 {assigned} · 剩余 {remaining}
          {exceeded && ' · 超额!'}
        </span>
      </header>

      <div className="columns">
        <div className="column column-unassigned">
          <h3>未分配 / 待决（{unassigned.length}）</h3>
          <div className="card-list">
            {unassigned.map((sample) => (
              <SampleCard key={sample.id} sample={sample} />
            ))}
            {unassigned.length === 0 && <p className="column-empty">暂无</p>}
          </div>
        </div>

        {investigatorIds.map((investigatorId) => {
          const investigator = state.investigators.find((item) => item.id === investigatorId);
          const owned = samples.filter((sample) => sample.investigatorId === investigatorId);
          const dropKey = `${stratum.id}:${investigatorId}`;
          return (
            <div
              key={investigatorId}
              className={`column drop-zone ${dragOver === dropKey ? 'drag-over' : ''}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(dropKey);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => onDrop(investigatorId, stratum.id, event)}
            >
              <h3>
                {investigator?.name}
                <em className="count-badge">{owned.length}</em>
              </h3>
              <div className="card-list">
                {owned.map((sample) => (
                  <SampleCard key={sample.id} sample={sample} />
                ))}
                {owned.length === 0 && <p className="column-empty">拖拽样本到此处</p>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SampleCard({ sample }: { sample: Sample }): JSX.Element {
  const state = useAppState();
  const mine = sample.lockedBy === store.sessionId;
  const lockedElsewhere = sample.lockedBy !== null && !mine;
  const investigator = state.investigators.find((item) => item.id === sample.investigatorId);

  function startDrag(event: React.DragEvent): void {
    event.dataTransfer.setData('application/json', JSON.stringify({ sampleId: sample.id }));
    event.dataTransfer.effectAllowed = 'move';
  }

  return (
    <article
      className={`sample-card status-${sample.status} ${lockedElsewhere ? 'locked-remote' : ''} ${mine ? 'locked-mine' : ''}`}
      draggable={!lockedElsewhere}
      onDragStart={startDrag}
    >
      <div className="card-head">
        <strong>{sample.code}</strong>
        {sample.status === 'locked' && <span className="lock-tag">{mine ? '🔒我锁定' : '🔒他端锁定'}</span>}
        {sample.status === 'pending' && <span className="pending-tag">待决·{reasonLabel(sample.pendingReason)}</span>}
      </div>
      {investigator && <div className="card-owner">{investigator.name}</div>}
      {sample.conflictNote && <div className="conflict-note">{sample.conflictNote}</div>}
      <div className="card-actions">
        {sample.status !== 'locked' ? (
          <button className="btn-mini" onClick={() => store.lock(sample.id)}>
            锁定
          </button>
        ) : mine ? (
          <button className="btn-mini" onClick={() => store.unlock(sample.id)}>
            解锁
          </button>
        ) : null}
        {sample.investigatorId && !lockedElsewhere && (
          <button className="btn-mini" onClick={() => store.unassign(sample.id)}>
            取消分配
          </button>
        )}
        {!lockedElsewhere && sample.status !== 'pending' && (
          <button
            className="btn-mini"
            onClick={() => store.pending(sample.id, 'manual', '人工移入待决队列')}
          >
            送待决
          </button>
        )}
      </div>
      <div className="card-meta">v{sample.version}</div>
    </article>
  );
}

function reasonLabel(reason: Sample['pendingReason']): string {
  switch (reason) {
    case 'duplicate':
      return '重复分配';
    case 'quota':
      return '配额超额';
    case 'manual':
      return '人工';
    default:
      return '';
  }
}
