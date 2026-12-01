import { css } from 'lit';

export const sharedStyles = css`
  :host {
    --bg: #f4f6fb;
    --panel: #ffffff;
    --line: #d8deea;
    --text: #1f2733;
    --muted: #6b7688;
    --primary: #2f6fed;
    --primary-soft: #e3edff;
    --danger: #d64545;
    --danger-soft: #fde7e7;
    --warning: #b7791f;
    --warning-soft: #fdf1dc;
    --ok: #2f9e62;
    --group: #8b5cf6;
    --group-soft: #f1eafe;
    color: var(--text);
    font-family: 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif;
    font-size: 13px;
  }

  .panel {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 14px;
  }

  h2 {
    font-size: 14px;
    margin: 0 0 10px;
  }

  h3 {
    font-size: 13px;
    margin: 14px 0 6px;
    color: var(--muted);
  }

  button {
    border: 1px solid var(--line);
    background: #fff;
    color: var(--text);
    border-radius: 7px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 12px;
  }

  button:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  button.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }

  button.primary:hover {
    opacity: 0.9;
    color: #fff;
  }

  button.danger {
    color: var(--danger);
    border-color: var(--danger);
  }

  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  input,
  select {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid var(--line);
    border-radius: 7px;
    padding: 6px 8px;
    font-size: 12px;
    color: var(--text);
    background: #fff;
  }

  input:focus,
  select:focus {
    outline: none;
    border-color: var(--primary);
  }

  label {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin: 8px 0 4px;
  }

  .badge {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
    line-height: 18px;
  }
`;
