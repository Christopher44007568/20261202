import { css } from 'lit';

export const sharedStyles = css`
  :host {
    --bg: #f4f6fb;
    --panel: #ffffff;
    --border: #d9deea;
    --text: #1d2433;
    --muted: #667085;
    --primary: #2f5bea;
    --primary-soft: #e7edfe;
    --danger: #c0392b;
    --danger-soft: #fdecea;
    --warning: #b76e00;
    --warning-soft: #fff4e0;
    --ok: #1e7d4f;
    --ok-soft: #e6f4ec;
    font-family:
      'PingFang SC', 'Microsoft YaHei', system-ui, -apple-system, 'Segoe UI',
      sans-serif;
    color: var(--text);
  }

  * {
    box-sizing: border-box;
  }

  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 14px 16px;
  }

  h1,
  h2,
  h3 {
    margin: 0 0 10px;
  }

  h2 {
    font-size: 16px;
  }

  h3 {
    font-size: 14px;
    color: var(--muted);
  }

  button {
    font: inherit;
    border: 1px solid var(--border);
    background: #fff;
    color: var(--text);
    border-radius: 7px;
    padding: 6px 12px;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    border-color: var(--primary);
    color: var(--primary);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  button.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }

  button.primary:hover:not(:disabled) {
    color: #fff;
    filter: brightness(1.08);
  }

  button.danger {
    color: var(--danger);
    border-color: #e6b3ad;
    background: var(--danger-soft);
  }

  button.ghost {
    border-color: transparent;
    background: transparent;
    padding: 2px 6px;
  }

  input,
  select,
  textarea {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 6px 9px;
    background: #fff;
    color: var(--text);
  }

  input:focus,
  select:focus,
  textarea:focus {
    outline: 2px solid var(--primary-soft);
    border-color: var(--primary);
  }

  .badge {
    display: inline-block;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 12px;
    line-height: 1.6;
    background: var(--primary-soft);
    color: var(--primary);
  }

  .badge.warn {
    background: var(--warning-soft);
    color: var(--warning);
  }

  .badge.danger {
    background: var(--danger-soft);
    color: var(--danger);
  }

  .badge.ok {
    background: var(--ok-soft);
    color: var(--ok);
  }

  .muted {
    color: var(--muted);
    font-size: 12px;
  }

  .row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  th,
  td {
    text-align: left;
    padding: 7px 8px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }

  th {
    color: var(--muted);
    font-weight: 600;
    font-size: 12px;
  }

  code {
    background: #eef1f7;
    padding: 1px 5px;
    border-radius: 5px;
    font-size: 12px;
  }
`;
