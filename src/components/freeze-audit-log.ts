import { icons } from "../icons";
import type { AppState, AuditEvent, AuditKind } from "../types";
import { escapeHtml, formatDateTime, relativeTime } from "../utils";

export interface AuditData {
  state: AppState;
}

const KIND_META: Record<AuditKind, { label: string; icon: string }> = {
  requested: { label: "申请", icon: icons.snowflake },
  approved: { label: "批准", icon: icons.lock },
  rejected: { label: "拒绝", icon: icons.x },
  expired: { label: "到期", icon: icons.unlock },
  "draft-saved": { label: "保存", icon: icons.save },
};

export class FreezeAuditLog extends HTMLElement {
  private data: AuditData | null = null;
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  set model(value: AuditData) {
    this.data = value;
    this.render();
  }

  private render(): void {
    if (!this.data) return;
    const events = this.data.state.audit.slice(0, 12);
    this.root.innerHTML = `
      <style>
        :host { display: block; min-width: 0; }
        * { box-sizing: border-box; }
        .panel {
          border: 1px solid #d9d4c7;
          border-radius: 17px;
          background: rgba(251, 250, 245, 0.9);
          box-shadow: 0 14px 35px rgba(38, 47, 39, 0.05);
          overflow: hidden;
        }
        .head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 16px 20px 13px;
          border-bottom: 1px solid #e5e0d4;
        }
        .title-line { display: flex; align-items: center; gap: 9px; }
        .title-icon {
          display: grid;
          place-items: center;
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: #e9ede2;
          color: #4f6c50;
        }
        .title-icon svg { width: 14px; height: 14px; }
        h2 {
          margin: 0;
          color: #26362d;
          font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
          font-size: 16px;
        }
        .sub {
          display: block;
          margin-top: 2px;
          color: #91978e;
          font-size: 8px;
          letter-spacing: 0.05em;
        }
        .persist {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 7px;
          border: 1px solid #d8ddd1;
          border-radius: 999px;
          background: #f1f4ec;
          color: #647561;
          font-size: 8px;
          font-weight: 650;
          white-space: nowrap;
        }
        .persist::before {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #6c8c67;
          content: "";
        }
        .timeline {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0;
          padding: 4px 12px 12px;
        }
        .event {
          position: relative;
          display: grid;
          grid-template-columns: 22px minmax(0, 1fr);
          gap: 8px;
          padding: 10px 9px;
          border-radius: 9px;
        }
        .event:hover { background: #f5f2e9; }
        .event-icon {
          display: grid;
          place-items: center;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: #e9ece4;
          color: #62725f;
        }
        .event-icon svg { width: 11px; height: 11px; }
        .event.approved .event-icon { background: #e0ebdb; color: #456a45; }
        .event.rejected .event-icon { background: #f1dfd5; color: #8b4f37; }
        .event.expired .event-icon { background: #e9e7e0; color: #73746d; }
        .event.requested .event-icon { background: #e6eadd; color: #54694d; }
        .event-main { min-width: 0; }
        .event-top { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; }
        .kind {
          padding: 2px 4px;
          border-radius: 3px;
          background: #edeae1;
          color: #747a72;
          font-size: 7px;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .event-time { margin-left: auto; color: #a2a69e; font-size: 7px; white-space: nowrap; }
        .detail {
          margin: 0;
          color: #566159;
          font-size: 9px;
          line-height: 1.5;
        }
        .note {
          display: -webkit-box;
          margin: 4px 0 0;
          overflow: hidden;
          color: #8b8376;
          font-size: 8px;
          line-height: 1.45;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
        }
        .actor { display: block; margin-top: 4px; color: #a0a49c; font-size: 7px; }
        @media (max-width: 1100px) {
          .timeline { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 700px) {
          .timeline { grid-template-columns: 1fr; }
          .head { padding: 15px 17px 12px; }
        }
      </style>
      <section class="panel" aria-label="本机审计记录">
        <header class="head">
          <div class="title-line">
            <span class="title-icon">${icons.history}</span>
            <div>
              <h2>本机审计记录</h2>
              <span class="sub">AUDIT TRAIL · 刷新页面后仍会保留</span>
            </div>
          </div>
          <span class="persist">LOCAL STORAGE</span>
        </header>
        <div class="timeline">
          ${events.map((event) => this.renderEvent(event)).join("")}
        </div>
      </section>
    `;
  }

  private renderEvent(event: AuditEvent): string {
    const meta = KIND_META[event.kind];
    return `
      <article class="event ${event.kind}">
        <span class="event-icon">${meta.icon}</span>
        <div class="event-main">
          <div class="event-top">
            <span class="kind">${meta.label}</span>
            <span class="event-time" title="${formatDateTime(event.at)}">${relativeTime(event.at)}</span>
          </div>
          <p class="detail">${escapeHtml(event.detail)}</p>
          ${event.note ? `<p class="note">“${escapeHtml(event.note)}”</p>` : ""}
          <span class="actor">${escapeHtml(event.actorName)} · TAB ${escapeHtml(event.actorTab)}</span>
        </div>
      </article>
    `;
  }
}

customElements.define("freeze-audit-log", FreezeAuditLog);
