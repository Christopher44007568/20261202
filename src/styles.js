import { css } from 'lit';

export const panelStyles = css`
  :host {
    display: block;
    color: #1f2937;
    font-size: 13px;
  }
  .panel {
    background: #ffffff;
    border: 1px solid #d9dee7;
    border-radius: 10px;
    padding: 12px 14px;
    margin-bottom: 12px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  }
  h2 {
    margin: 0 0 10px;
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  h2 .count {
    font-weight: 500;
    color: #64748b;
  }
  label {
    display: block;
    font-size: 12px;
    color: #475569;
    margin: 8px 0 3px;
  }
  select,
  input,
  button {
    font: inherit;
  }
  select,
  input[type='text'],
  input[type='number'] {
    width: 100%;
    box-sizing: border-box;
    padding: 6px 8px;
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    background: #f8fafc;
    color: #0f172a;
  }
  select:focus,
  input:focus {
    outline: 2px solid #93c5fd;
    outline-offset: 0;
    border-color: #3b82f6;
  }
  button {
    cursor: pointer;
    border: 1px solid #cbd5e1;
    background: #f1f5f9;
    color: #1e293b;
    border-radius: 7px;
    padding: 6px 10px;
    transition: background 0.15s ease;
  }
  button:hover {
    background: #e2e8f0;
  }
  button.primary {
    background: #2563eb;
    border-color: #2563eb;
    color: #ffffff;
  }
  button.primary:hover {
    background: #1d4ed8;
  }
  button.danger {
    background: #ffffff;
    border-color: #fca5a5;
    color: #b91c1c;
  }
  button.danger:hover {
    background: #fef2f2;
  }
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .muted {
    color: #64748b;
  }
  .badge {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
  }
  .badge.ok {
    background: #dcfce7;
    color: #15803d;
  }
  .badge.bad {
    background: #fee2e2;
    color: #b91c1c;
  }
  .badge.warn {
    background: #fef3c7;
    color: #b45309;
  }
`;
