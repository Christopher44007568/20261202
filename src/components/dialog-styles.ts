export const dialogStyles = `
  :host { display: contents; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  dialog {
    width: min(520px, calc(100vw - 30px));
    max-height: min(760px, calc(100vh - 30px));
    padding: 0;
    border: 0;
    border-radius: 18px;
    background: #fbfaf5;
    color: #25322b;
    box-shadow: 0 30px 90px rgba(21, 31, 24, 0.32);
    overflow: hidden;
  }
  dialog::backdrop {
    background: rgba(25, 36, 29, 0.48);
    backdrop-filter: blur(3px);
  }
  dialog[open] { animation: modal-in 180ms ease-out; }
  @keyframes modal-in {
    from { opacity: 0; transform: translateY(8px) scale(0.985); }
    to { opacity: 1; transform: none; }
  }
  .modal-body { display: flex; flex-direction: column; max-height: inherit; }
  .modal-head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 20px 21px 16px;
    border-bottom: 1px solid #e8e3d7;
    background:
      radial-gradient(circle at 90% 0%, rgba(208, 226, 171, 0.48), transparent 13rem),
      #faf8f1;
  }
  .modal-icon {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 37px;
    height: 37px;
    border-radius: 10px;
    background: #e7ecde;
    color: #466446;
  }
  .modal-icon svg { width: 18px; height: 18px; }
  .modal-heading { flex: 1; min-width: 0; }
  .kicker {
    margin-bottom: 4px;
    color: #788475;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 8px;
    font-weight: 750;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  h2 {
    margin: 0;
    color: #1b2a22;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: 21px;
    line-height: 1.25;
  }
  .close {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid #ded9ce;
    border-radius: 7px;
    background: rgba(255,255,255,0.55);
    color: #737b72;
    cursor: pointer;
  }
  .close svg { width: 13px; height: 13px; }
  .close:hover { background: #f1eee4; color: #3e4a41; }
  form { display: flex; flex-direction: column; min-height: 0; }
  .scroll {
    display: grid;
    gap: 15px;
    padding: 18px 21px;
    overflow-y: auto;
  }
  .field { display: grid; gap: 6px; }
  .field-label {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    color: #657067;
    font-size: 9px;
    font-weight: 750;
    letter-spacing: 0.06em;
  }
  .field-label small { color: #9a9f96; font-size: 8px; font-weight: 500; letter-spacing: 0; }
  textarea, input, select {
    width: 100%;
    border: 1px solid #dcd7ca;
    border-radius: 8px;
    background: #fffef9;
    color: #26332c;
  }
  textarea {
    min-height: 84px;
    padding: 10px 11px;
    font-size: 11px;
    line-height: 1.6;
    resize: vertical;
  }
  input {
    height: 38px;
    padding: 0 11px;
    font-size: 11px;
  }
  select { height: 38px; padding: 0 10px; font-size: 11px; }
  textarea:focus, input:focus, select:focus {
    border-color: #829b80;
    outline: none;
    box-shadow: 0 0 0 3px rgba(100, 130, 94, 0.1);
  }
  .duration-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
  }
  .duration {
    min-height: 35px;
    border: 1px solid #ddd8cc;
    border-radius: 7px;
    background: #fbfaf4;
    color: #737b72;
    font-size: 10px;
    font-weight: 650;
    cursor: pointer;
  }
  .duration.is-active {
    border-color: #5c7a5b;
    background: #edf2e6;
    color: #35573a;
    box-shadow: inset 0 0 0 1px #5c7a5b;
  }
  .persona-strip {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 10px;
    border-radius: 8px;
    background: #eff1e8;
    color: #657364;
    font-size: 9px;
    line-height: 1.45;
  }
  .persona-strip svg { width: 14px; height: 14px; flex: 0 0 auto; }
  .persona-strip strong { color: #34483a; }
  .check-block {
    padding: 12px;
    border: 1px solid #dfd9cc;
    border-radius: 10px;
    background: #f7f4eb;
  }
  .check-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .check-head svg { width: 14px; height: 14px; color: #826a48; }
  .check-head strong { color: #4e4a3e; font-size: 10px; }
  .check-head span {
    margin-left: auto;
    padding: 3px 6px;
    border-radius: 999px;
    background: #eadfcd;
    color: #805c2c;
    font-size: 8px;
    font-weight: 750;
  }
  .drafts { display: grid; gap: 6px; }
  .draft {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr);
    gap: 7px;
    padding: 8px;
    border: 1px solid #e1dacd;
    border-radius: 7px;
    background: #fffdf8;
  }
  .draft-avatar {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #e5e9dc;
    color: #4f664d;
    font-size: 9px;
    font-weight: 800;
  }
  .draft-main { min-width: 0; }
  .draft-main strong { display: block; color: #445048; font-size: 9px; }
  .draft-main p {
    margin: 3px 0 0;
    overflow: hidden;
    color: #8b8d83;
    font-size: 8px;
    line-height: 1.45;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .clean {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 10px;
    border: 1px solid #dce4d5;
    border-radius: 8px;
    background: #f0f4eb;
    color: #5b7358;
    font-size: 9px;
  }
  .clean svg { width: 14px; height: 14px; }
  .confirm-check {
    display: grid;
    grid-template-columns: 15px minmax(0, 1fr);
    gap: 8px;
    align-items: start;
    margin-top: 10px;
    color: #685f50;
    font-size: 9px;
    line-height: 1.5;
    cursor: pointer;
  }
  .confirm-check input {
    width: 14px;
    height: 14px;
    margin: 1px 0 0;
    accent-color: #315c42;
  }
  .warning {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    padding: 9px 10px;
    border-radius: 8px;
    background: #f6e9df;
    color: #81543e;
    font-size: 9px;
    line-height: 1.5;
  }
  .warning svg { width: 13px; height: 13px; flex: 0 0 auto; margin-top: 1px; }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 13px 21px 17px;
    border-top: 1px solid #e9e3d8;
    background: #faf8f2;
  }
  .actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 35px;
    padding: 0 14px;
    border: 1px solid #d7d2c6;
    border-radius: 7px;
    background: #fbfaf4;
    color: #606961;
    font-size: 10px;
    font-weight: 750;
    cursor: pointer;
  }
  .actions button svg { width: 13px; height: 13px; }
  .actions button:hover { background: #f2efe6; }
  .actions .primary { border-color: #214d3d; background: #214d3d; color: #fffdf8; }
  .actions .primary:hover { background: #2e5e4a; }
  .actions .danger { border-color: #8e4c35; background: #8e4c35; color: #fffdf8; }
  .actions .danger:hover { background: #a15a40; }
  @media (max-width: 560px) {
    dialog { width: calc(100vw - 20px); max-height: calc(100vh - 20px); }
    .modal-head, .scroll, .actions { padding-left: 16px; padding-right: 16px; }
  }
`;
