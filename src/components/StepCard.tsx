import type { AlignmentKind, RouteStep } from "../engine/types.ts";

const KIND_LABEL: Record<AlignmentKind, string> = {
  reusable: "可复用",
  conflict: "冲突",
  removed: "换线移除",
  added: "必须新增",
};

interface StepCardProps {
  step: RouteStep;
  kind: AlignmentKind;
  nameMismatch?: boolean;
  pinned?: boolean;
  children?: React.ReactNode;
}

export function StepCard({ step, kind, nameMismatch, pinned, children }: StepCardProps) {
  return (
    <div className={`step-card ${kind}`}>
      <div className="step-head">
        <span className="step-name">{step.name}</span>
        <span className={`badge ${kind}`}>{KIND_LABEL[kind]}</span>
        {nameMismatch && <span className="badge">名称交叉</span>}
        {pinned && <span className="badge pinned">已锁定</span>}
        <span className="badge">{step.equipment}</span>
      </div>
      <div className="step-meta">
        <div>工具：{step.tools.length > 0 ? step.tools.join("、") : "—"}</div>
        <div>角色：{step.roles.length > 0 ? step.roles.join("、") : "—"}</div>
        <div>
          阻塞：
          {step.blockers.length > 0
            ? step.blockers.map((b) => `${b.kind}(${b.code})`).join("、")
            : "无"}
        </div>
        <div>时长：{step.durationMin} 分钟</div>
      </div>
      {children}
    </div>
  );
}
