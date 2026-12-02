export const editorStyles = `
  :host { display: block; min-width: 0; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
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
    gap: 12px;
    padding: 20px 21px 15px;
    border-bottom: 1px solid #e5e0d4;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 5px;
    color: #728074;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .eyebrow svg { width: 13px; height: 13px; }
  .code {
    color: #8a9289;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    font-weight: 600;
  }
  .head-meta { display: grid; gap: 3px; text-align: right; }
  .head-meta strong { font-size: 10px; font-weight: 700; color: #59675c; }
  .head-meta span { font-size: 9px; color: #92988f; }
  .lock-banner {
    display: grid;
    gap: 7px;
    padding: 13px 18px;
    border-bottom: 1px solid #ebd6c9;
    background:
      linear-gradient(105deg, rgba(255,255,255,0.35), transparent 60%),
      #f7e8df;
    color: #713a29;
  }
  .lock-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 750;
  }
  .lock-title svg { width: 16px; height: 16px; }
  .lock-title time {
    margin-left: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .lock-copy {
    color: #8c5c4c;
    font-size: 10px;
    line-height: 1.55;
  }
  .form { display: grid; gap: 15px; padding: 18px 21px 20px; }
  .field { display: grid; gap: 6px; }
  .field-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: #687268;
    font-size: 9px;
    font-weight: 750;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .field-label small {
    color: #9a9e95;
    font-size: 8px;
    font-weight: 500;
    letter-spacing: 0.03em;
    text-transform: none;
  }
  input, textarea, select {
    width: 100%;
    border: 1px solid #dcd7ca;
    border-radius: 8px;
    background: #fffef9;
    color: #25322b;
    transition: border-color 150ms ease, background 150ms ease, box-shadow 150ms ease;
  }
  input {
    height: 38px;
    padding: 0 11px;
    font-size: 12px;
    font-weight: 650;
  }
  textarea {
    min-height: 194px;
    padding: 11px 12px;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: 12px;
    line-height: 1.78;
    resize: vertical;
  }
  select {
    height: 37px;
    padding: 0 10px;
    font-size: 11px;
  }
  input:focus, textarea:focus, select:focus {
    border-color: #819a7f;
    background: #fff;
    box-shadow: 0 0 0 3px rgba(100, 130, 94, 0.1);
    outline: none;
  }
  input[readonly], textarea[readonly], select:disabled {
    border-color: #e5ded2;
    background:
      repeating-linear-gradient(-45deg, transparent, transparent 7px, rgba(120, 100, 83, 0.025) 7px, rgba(120, 100, 83, 0.025) 14px),
      #f4f0e7;
    color: #6c6f68;
    cursor: not-allowed;
  }
  .message {
    display: none;
    align-items: center;
    gap: 6px;
    color: #a25235;
    font-size: 10px;
    line-height: 1.45;
  }
  .message.is-visible { display: flex; }
  .message svg { width: 13px; height: 13px; flex: 0 0 auto; }
  .form-foot {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-top: 2px;
  }
  .draft-state {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: #899087;
    font-size: 9px;
    line-height: 1.3;
  }
  .draft-state::before {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #aeb5aa;
    content: "";
  }
  .draft-state.is-dirty { color: #8a5d2a; }
  .draft-state.is-dirty::before { background: #c27a46; box-shadow: 0 0 0 3px #f3e5d5; }
  .actions { display: flex; gap: 7px; margin-left: auto; }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 33px;
    padding: 0 12px;
    border: 1px solid #d7d2c6;
    border-radius: 7px;
    background: #fbfaf4;
    color: #5b645d;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    transition: 150ms ease;
  }
  button svg { width: 13px; height: 13px; }
  button:hover:not(:disabled) { border-color: #b9beb2; background: #f3f1e8; }
  button.primary { border-color: #214d3d; background: #214d3d; color: #fffef8; }
  button.primary:hover:not(:disabled) { background: #2d604c; }
  button:disabled { opacity: 0.48; cursor: not-allowed; }
  .empty {
    display: grid;
    place-items: center;
    flex: 1;
    padding: 40px;
    color: #8b9188;
    text-align: center;
  }
  .empty svg { width: 30px; height: 30px; margin-bottom: 10px; color: #a8afa3; }
  @media (max-width: 760px) {
    .panel { min-height: auto; }
    .form { padding: 16px 17px 18px; }
  }
`;
