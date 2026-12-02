export const queueStyles = `
  :host { display: block; min-width: 0; }
  * { box-sizing: border-box; }
  .panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 502px;
    border: 1px solid #d9d4c7;
    border-radius: 18px;
    background: rgba(251, 250, 245, 0.94);
    box-shadow: 0 14px 35px rgba(38, 47, 39, 0.06);
    overflow: hidden;
  }
  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 20px 19px 14px;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 6px;
    color: #728074;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .eyebrow svg { width: 13px; height: 13px; }
  h2 {
    margin: 0;
    color: #19261f;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: 20px;
    line-height: 1.1;
  }
  .new-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 30px;
    padding: 0 10px;
    border: 1px solid #214d3d;
    border-radius: 7px;
    background: #214d3d;
    color: #fffdf7;
    font-size: 9px;
    font-weight: 750;
    cursor: pointer;
    white-space: nowrap;
    transition: 150ms ease;
  }
  .new-button svg { width: 12px; height: 12px; }
  .new-button:hover { background: #2c5e49; }
  .new-button:disabled {
    border-color: #c9cbc2;
    background: #e8e7df;
    color: #8e938a;
    cursor: not-allowed;
  }
  .tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 0 19px 12px;
    padding: 3px;
    border-radius: 8px;
    background: #eeece3;
  }
  .tab {
    min-height: 27px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #777f76;
    font-size: 9px;
    font-weight: 700;
    cursor: pointer;
  }
  .tab.is-active {
    background: #fbfaf5;
    color: #26372d;
    box-shadow: 0 1px 4px rgba(51, 59, 50, 0.12);
  }
  .tab b {
    display: inline-grid;
    place-items: center;
    min-width: 16px;
    height: 16px;
    margin-left: 4px;
    padding: 0 4px;
    border-radius: 999px;
    background: #e7d3bd;
    color: #74482e;
    font-size: 8px;
  }
  .active-lock {
    margin: 0 19px 12px;
    padding: 12px 13px;
    border: 1px solid #decdc0;
    border-radius: 10px;
    background: #f7ece2;
  }
  .active-label {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 6px;
    color: #77452f;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.06em;
  }
  .active-label svg { width: 13px; height: 13px; }
  .active-lock strong { display: block; color: #4e3529; font-size: 11px; }
  .active-lock p {
    margin: 4px 0 8px;
    color: #886554;
    font-size: 9px;
    line-height: 1.5;
  }
  .active-countdown {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    color: #906c58;
    font-size: 8px;
  }
  .active-countdown time {
    color: #6f3d27;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 16px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }
  .cards {
    display: grid;
    gap: 9px;
    align-content: start;
    max-height: 462px;
    padding: 0 12px 14px;
    overflow-y: auto;
    scrollbar-color: #cfcbbf transparent;
    scrollbar-width: thin;
  }
  .request-card {
    padding: 13px;
    border: 1px solid #e0dbcf;
    border-radius: 11px;
    background: #fdfcf7;
  }
  .request-card.is-own { border-color: #d7d9ca; background: #f8f8f0; }
  .card-top {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 9px;
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 27px;
    height: 27px;
    border-radius: 50%;
    background: #dfe7d1;
    color: #3b5b3e;
    font-size: 10px;
    font-weight: 800;
  }
  .who { min-width: 0; flex: 1; }
  .who strong { display: block; font-size: 10px; color: #293b30; }
  .who span { display: block; margin-top: 2px; color: #94998f; font-size: 8px; }
  .origin {
    padding: 3px 5px;
    border-radius: 4px;
    background: #ecece3;
    color: #6f766d;
    font-size: 7px;
    font-weight: 700;
    white-space: nowrap;
  }
  .origin.remote { background: #e8eddd; color: #496444; }
  .reason {
    margin: 0 0 9px;
    color: #59635b;
    font-size: 10px;
    line-height: 1.58;
  }
  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-bottom: 10px;
  }
  .meta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px;
    border-radius: 4px;
    background: #f0ede4;
    color: #7a8178;
    font-size: 8px;
  }
  .meta.draft {
    background: #f4e6d3;
    color: #8a5b28;
  }
  .meta svg { width: 10px; height: 10px; }
  .card-actions { display: flex; gap: 6px; }
  .card-actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 28px;
    border: 1px solid #d8d3c5;
    border-radius: 6px;
    background: #fbfaf4;
    color: #687067;
    font-size: 8px;
    font-weight: 750;
    cursor: pointer;
    transition: 150ms ease;
  }
  .card-actions button svg { width: 11px; height: 11px; }
  .inspect { flex: 1; padding: 0 8px; border-color: #b9c6b2 !important; background: #eef2e7 !important; color: #365d3f !important; }
  .inspect:hover:not(:disabled) { background: #e2ebd7 !important; }
  .reject { padding: 0 9px; }
  .reject:hover:not(:disabled) { border-color: #d7b7a8; background: #f8eee8; color: #8c4f37; }
  .card-actions button:disabled { opacity: 0.45; cursor: not-allowed; }
  .waiting {
    color: #92978e;
    font-size: 8px;
    align-self: center;
  }
  .empty {
    display: grid;
    place-items: center;
    margin: 6px 19px 18px;
    padding: 34px 16px;
    border: 1px dashed #d9d5c9;
    border-radius: 10px;
    color: #8d938a;
    text-align: center;
  }
  .empty-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    margin-bottom: 9px;
    border-radius: 50%;
    background: #ebece3;
    color: #7d8879;
  }
  .empty-icon svg { width: 17px; height: 17px; }
  .empty strong { display: block; margin-bottom: 4px; color: #5d685f; font-size: 10px; }
  .empty p { max-width: 190px; margin: 0; font-size: 9px; line-height: 1.55; }
  .history-card { padding: 12px 13px; border: 1px solid #e1dcd0; border-radius: 10px; background: #fdfcf7; }
  .history-top { display: flex; align-items: center; gap: 7px; margin-bottom: 6px; }
  .verdict {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px;
    border-radius: 4px;
    font-size: 8px;
    font-weight: 800;
  }
  .verdict svg { width: 10px; height: 10px; }
  .verdict.approved { background: #e5eee0; color: #426a45; }
  .verdict.rejected { background: #f2e2d9; color: #8e4f38; }
  .verdict.expired { background: #eae8e1; color: #76756d; }
  .history-time { margin-left: auto; color: #9a9e95; font-size: 8px; }
  .history-card h3 { margin: 0 0 4px; color: #39463c; font-size: 10px; }
  .history-card p { margin: 0; color: #81877e; font-size: 9px; line-height: 1.5; }
  .history-note {
    margin-top: 7px !important;
    padding: 6px 8px;
    border-left: 2px solid #c9bca8;
    background: #f5f1e7;
    color: #796b59 !important;
  }
  .history-meta { margin-top: 6px; color: #999e95; font-size: 8px; }
  @media (max-width: 760px) {
    .panel { min-height: 430px; }
    .cards { max-height: none; }
  }
`;
