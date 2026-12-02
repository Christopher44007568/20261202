import { icons } from "../icons";
import type { AppState, FreezeRequest, Identity, RecordStatus } from "../types";
import { escapeHtml, formatDateTime } from "../utils";

const STATUS_LABEL: Record<RecordStatus, string> = {
  stable: "稳定",
  "needs-review": "待复核",
  archived: "已归档",
};

export interface RecordListData {
  state: AppState;
  identity: Identity;
  selectedId: string;
  activeLock?: FreezeRequest;
}

export class FreezeRecordList extends HTMLElement {
  private data: RecordListData | null = null;
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  set model(value: RecordListData) {
    this.data = value;
    this.render();
  }

  connect(): void {
    this.render();
  }

  private render(): void {
    if (!this.data) return;
    const { state, identity, selectedId, activeLock } = this.data;
    const ownDrafts = state.drafts.filter(
      (draft) => draft.ownerTab === identity.tab,
    );
    const records = state.records
      .map((record) => {
        const selected = record.id === selectedId;
        const hasOwnDraft = ownDrafts.some(
          (draft) => draft.recordId === record.id,
        );
        const otherDrafts = state.drafts.filter(
          (draft) =>
            draft.recordId === record.id && draft.ownerTab !== identity.tab,
        ).length;
        return `
          <button
            class="record-row ${selected ? "is-selected" : ""}"
            data-record-id="${escapeHtml(record.id)}"
            aria-pressed="${selected}"
          >
            <span class="record-code">${escapeHtml(record.code)}</span>
            <span class="record-main">
              <span class="record-title">
                ${escapeHtml(record.title)}
                ${hasOwnDraft ? '<span class="draft-tag">草稿</span>' : ""}
                ${otherDrafts ? `<span class="other-draft" title="${otherDrafts} 份其他标签页草稿"></span>` : ""}
              </span>
              <span class="record-sub">
                ${escapeHtml(record.owner)} · 修订 r${record.revision} ·
                ${formatDateTime(record.updatedAt)}
              </span>
            </span>
            <span class="status status-${record.status}">
              ${STATUS_LABEL[record.status]}
            </span>
            <span class="row-arrow">${icons.arrow}</span>
          </button>
        `;
      })
      .join("");

    this.root.innerHTML = `
      <style>
        :host { display: block; min-width: 0; }
        * { box-sizing: border-box; }
        .panel {
          height: 100%;
          border: 1px solid #d9d4c7;
          border-radius: 18px;
          background: rgba(251, 250, 245, 0.92);
          box-shadow: 0 14px 35px rgba(38, 47, 39, 0.06);
          overflow: hidden;
        }
        .panel-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          padding: 21px 22px 17px;
          border-bottom: 1px solid #e5e0d4;
        }
        .eyebrow {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 7px;
          color: #728074;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.15em;
          text-transform: uppercase;
        }
        .eyebrow svg { width: 13px; height: 13px; }
        h2 {
          margin: 0;
          color: #19261f;
          font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
          font-size: 21px;
          font-weight: 700;
          letter-spacing: -0.02em;
        }
        .count {
          display: inline-flex;
          align-items: center;
          min-height: 25px;
          padding: 3px 9px;
          border: 1px solid #dad6c9;
          border-radius: 999px;
          background: #f2efe6;
          color: #5e695f;
          font-size: 11px;
          white-space: nowrap;
        }
        .lock-strip {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 10px 22px;
          border-bottom: 1px solid #ecd8cc;
          background: #f8eae1;
          color: #7b3b29;
          font-size: 11px;
          line-height: 1.45;
        }
        .lock-strip svg { flex: 0 0 auto; width: 15px; height: 15px; }
        .lock-strip strong { font-weight: 700; }
        .list { padding: 7px; }
        .record-row {
          display: grid;
          grid-template-columns: 56px minmax(0, 1fr) auto 16px;
          align-items: center;
          gap: 11px;
          width: 100%;
          min-height: 68px;
          padding: 11px 12px;
          border: 1px solid transparent;
          border-radius: 11px;
          background: transparent;
          text-align: left;
          cursor: pointer;
          transition: background 150ms ease, border-color 150ms ease, transform 150ms ease;
        }
        .record-row + .record-row { border-top-color: #efebe1; border-radius: 0; }
        .record-row:hover { background: #f6f3e9; }
        .record-row.is-selected {
          border-color: #bfcbb9;
          border-radius: 11px;
          background: #edf1e7;
          box-shadow: inset 0 0 0 1px rgba(255,255,255,0.65);
        }
        .record-code {
          color: #7b877c;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.04em;
        }
        .record-main { display: grid; min-width: 0; gap: 5px; }
        .record-title {
          display: flex;
          align-items: center;
          gap: 7px;
          overflow: hidden;
          color: #223029;
          font-size: 13px;
          font-weight: 650;
          line-height: 1.25;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .record-sub {
          overflow: hidden;
          color: #81897f;
          font-size: 10px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .draft-tag {
          padding: 2px 5px;
          border-radius: 4px;
          background: #f2d6a8;
          color: #815218;
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 0.08em;
        }
        .other-draft {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #c27a46;
          box-shadow: 0 0 0 3px #f5e7d8;
        }
        .status {
          padding: 4px 7px;
          border-radius: 999px;
          font-size: 9px;
          font-weight: 700;
          white-space: nowrap;
        }
        .status-stable { background: #e7eee2; color: #49674e; }
        .status-needs-review { background: #f4e7cf; color: #8d5a1e; }
        .status-archived { background: #e9e7e1; color: #77786f; }
        .row-arrow {
          display: grid;
          place-items: center;
          color: #a3aaa1;
          opacity: 0;
          transform: translateX(-4px);
          transition: 150ms ease;
        }
        .row-arrow svg { width: 14px; height: 14px; }
        .record-row:hover .row-arrow,
        .record-row.is-selected .row-arrow { opacity: 1; transform: none; }
        @media (max-width: 760px) {
          .panel-head { padding: 18px; }
          .record-row { grid-template-columns: 48px minmax(0, 1fr) auto; }
          .row-arrow { display: none; }
        }
      </style>
      <section class="panel" aria-label="记录集合">
        <header class="panel-head">
          <div>
            <div class="eyebrow">${icons.file} Collection / 记录集合</div>
            <h2>${escapeHtml(state.collectionName)}</h2>
          </div>
          <span class="count">${state.records.length} 条记录</span>
        </header>
        ${
          activeLock
            ? `<div class="lock-strip">${icons.lock}<span>冻结生效中 · 由 <strong>${escapeHtml(activeLock.requesterName)}</strong> 申请，集合当前只读</span></div>`
            : ""
        }
        <div class="list" role="list">${records}</div>
      </section>
    `;

    this.root.querySelectorAll<HTMLButtonElement>("[data-record-id]").forEach(
      (button) => {
        button.addEventListener("click", () => {
          this.dispatchEvent(
            new CustomEvent("record-select", {
              bubbles: true,
              composed: true,
              detail: { recordId: button.dataset.recordId },
            }),
          );
        });
      },
    );
  }
}

customElements.define("freeze-record-list", FreezeRecordList);
