import { css } from 'lit';

const baseStyles = css`
  :host {
    --ink: #18212f;
    --muted: #667085;
    --line: #dfe4ec;
    --soft: #f4f7fb;
    --blue: #2563eb;
    --blue-dark: #1d4ed8;
    --green: #138a4b;
    --danger: #d92d20;
    display: block;
    height: 100dvh;
    min-height: 480px;
    color: var(--ink);
    font-family:
      Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
      "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 14px;
    line-height: 1.4;
    background: #eef2f7;
    -webkit-font-smoothing: antialiased;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }

  button,
  label {
    -webkit-tap-highlight-color: transparent;
  }

  button {
    color: inherit;
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  svg {
    display: block;
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .visually-hidden {
    position: fixed;
    left: -10000px;
    width: 1px;
    height: 1px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 66px;
    padding: 9px 12px;
    background: #fff;
    border-bottom: 1px solid var(--line);
    box-shadow: 0 1px 0 rgb(15 23 42 / 3%);
    position: relative;
    z-index: 20;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 0 0 264px;
    min-width: 0;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 11px;
    color: #fff;
    background: linear-gradient(145deg, #3478f6, #1d5be8);
    box-shadow: 0 5px 14px rgb(37 99 235 / 24%);
  }

  .brand-mark svg {
    width: 23px;
    height: 23px;
  }

  .brand-copy {
    min-width: 0;
  }

  .brand h1 {
    margin: 0;
    font-size: 18px;
    line-height: 1.25;
    font-weight: 720;
    letter-spacing: -0.015em;
    white-space: nowrap;
  }

  .brand p {
    margin: 2px 0 0;
    color: var(--muted);
    font-size: 11px;
    white-space: nowrap;
  }

  .toolbar-actions {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    flex-wrap: wrap;
  }

  .action-button,
  .small-button,
  .tool-button,
  .square-button,
  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border: 1px solid #d5dce7;
    background: #fff;
    border-radius: 7px;
    min-height: 34px;
    padding: 0 12px;
    color: #283447;
    font-size: 13px;
    font-weight: 560;
    white-space: nowrap;
    text-decoration: none;
    user-select: none;
  }

  .action-button:hover,
  .small-button:hover,
  .tool-button:hover,
  .square-button:hover,
  .icon-button:hover {
    border-color: #aebbd0;
    background: #f8fafc;
  }

  .action-button.primary {
    color: #fff;
    border-color: var(--blue-dark);
    background: linear-gradient(180deg, #3478f6, #2563eb);
    box-shadow: 0 2px 6px rgb(37 99 235 / 22%);
  }

  .action-button.primary:hover {
    background: linear-gradient(180deg, #2f6feb, #1f57d5);
  }

  .action-button.primary svg {
    width: 16px;
    height: 16px;
  }

  .action-button.compact {
    min-width: 54px;
    padding-inline: 10px;
  }

  .small-button {
    min-height: 29px;
    padding: 0 9px;
    border-radius: 7px;
    font-size: 12px;
  }

  .small-button svg {
    width: 15px;
    height: 15px;
  }

  .tool-group,
  .zoom-group {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border-radius: 9px;
    background: #f1f4f9;
  }

  .tool-button {
    min-height: 31px;
    padding: 0 10px;
    border-color: transparent;
    background: transparent;
    font-size: 13px;
  }

  .tool-button svg {
    width: 16px;
    height: 16px;
  }

  .tool-button.active {
    color: var(--blue);
    border-color: #bcd0f9;
    background: #fff;
    box-shadow: 0 1px 3px rgb(15 23 42 / 8%);
  }

  .zoom-group {
    gap: 0;
    background: #fff;
    border: 1px solid #d5dce7;
    border-radius: 7px;
    padding: 0;
  }

  .square-button {
    width: 30px;
    min-height: 32px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    font-size: 19px;
    line-height: 1;
  }

  .zoom-readout {
    width: 58px;
    height: 32px;
    padding: 0 2px;
    border: 0;
    border-inline: 1px solid #e5e9f0;
    outline: 0;
    text-align: center;
    color: #263244;
    background: #fff;
    font-size: 12px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }

  .zoom-readout:focus {
    background: #eff6ff;
    box-shadow: inset 0 0 0 2px rgb(37 99 235 / 28%);
  }
`;

const layoutStyles = css`
  .workspace {
    display: grid;
    grid-template-columns: 288px minmax(0, 1fr);
    gap: 8px;
    flex: 1 1 auto;
    min-height: 0;
    padding: 8px;
  }

  .left-rail {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .panel {
    flex: 0 0 auto;
    padding: 14px;
    border: 1px solid #dce3ed;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 1px 2px rgb(15 23 42 / 4%);
  }

  .panel-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 9px;
  }

  .panel-title {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .panel-title h2 {
    margin: 0;
    font-size: 15px;
    line-height: 1.3;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  .count-badge {
    display: inline-grid;
    place-items: center;
    min-width: 21px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    color: #4f5f77;
    background: #edf1f7;
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .panel-note {
    margin: 0 0 11px;
    color: #6b778c;
    font-size: 11.5px;
    line-height: 1.55;
  }

  .panel-empty {
    margin: 8px 0 3px;
    color: #778398;
    font-size: 12px;
    line-height: 1.55;
  }

  .image-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .library-empty {
    padding: 14px 10px;
    border: 1px dashed #d7dee9;
    border-radius: 9px;
    color: #7a879b;
    background: #f9fbfd;
    font-size: 12px;
    text-align: center;
  }

  .image-item {
    position: relative;
    display: grid;
    grid-template-columns: 50px minmax(0, 1fr) 28px;
    align-items: center;
    gap: 9px;
    min-height: 67px;
    padding: 8px;
    border: 1px solid #e1e6ee;
    border-radius: 10px;
    background: #fff;
    cursor: pointer;
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
  }

  .image-item:hover {
    border-color: #b8c4d6;
  }

  .image-item.selected {
    border-color: #7aa2f7;
    box-shadow: 0 0 0 1px #7aa2f7 inset;
  }

  .image-item:focus-visible {
    outline: 2px solid #7aa2f7;
    outline-offset: 1px;
  }

  .image-thumbnail {
    width: 50px;
    height: 48px;
    border-radius: 5px;
    border: 1px solid #dce2ea;
    object-fit: cover;
    background: #eef2f7;
  }

  .image-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 2px;
  }

  .image-meta strong {
    overflow: hidden;
    color: #1e293b;
    font-size: 12.5px;
    line-height: 1.35;
    font-weight: 680;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .image-meta span {
    overflow: hidden;
    color: #7a8799;
    font-size: 10.5px;
    line-height: 1.35;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon-button {
    width: 28px;
    min-height: 28px;
    padding: 0;
    border-color: transparent;
    background: transparent;
    border-radius: 6px;
    color: #7c8798;
  }

  .icon-button svg {
    width: 16px;
    height: 16px;
  }

  .icon-button.danger:hover {
    color: var(--danger);
    border-color: #f0c4c0;
    background: #fff3f2;
  }

  .annotation-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .annotation-editor {
    padding: 9px 9px 8px;
    border: 1px solid #e0e5ed;
    border-radius: 10px;
    background: #fff;
    cursor: pointer;
    transition:
      border-color 120ms ease,
      background 120ms ease;
  }

  .annotation-editor:hover {
    border-color: #bdc9da;
  }

  .annotation-editor.selected {
    border-color: #7ea7fa;
    background: #f8fbff;
    box-shadow: 0 0 0 1px rgb(126 167 250 / 22%);
  }

  .annotation-editor-head {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 27px;
  }

  .color-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    flex: 0 0 auto;
    box-shadow: 0 0 0 2px #fff, 0 0 0 3px rgb(100 116 139 / 16%);
  }

  .annotation-name-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 27px;
    padding: 0 8px;
    border: 1px solid #dfe5ee;
    border-radius: 6px;
    outline: 0;
    background: #fff;
    color: #263244;
    font-size: 12px;
    font-weight: 620;
  }

  .annotation-name-input:focus,
  .coordinate-grid input:focus {
    border-color: #6f9cf7;
    box-shadow: 0 0 0 2px rgb(37 99 235 / 12%);
  }

  .coordinate-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 8px;
    margin-top: 8px;
  }

  .coordinate-grid label {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr);
    align-items: center;
    gap: 4px;
    color: #556176;
    font-size: 11px;
    font-weight: 650;
  }

  .coordinate-grid input {
    width: 100%;
    min-width: 0;
    height: 29px;
    padding: 0 7px;
    border: 1px solid #dfe5ee;
    border-radius: 6px;
    outline: 0;
    background: #fff;
    color: #263244;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .coordinate-note {
    margin: 7px 0 0;
    color: #8a96a8;
    font-size: 10px;
  }
`;

const canvasStyles = css`
  .canvas-panel {
    min-width: 0;
    min-height: 0;
    border-radius: 12px;
    overflow: hidden;
  }

  .canvas-viewport {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 260px;
    overflow: hidden;
    touch-action: none;
    user-select: none;
    background-color: #e9edf3;
    background-image:
      linear-gradient(45deg, #dde3ec 25%, transparent 25%),
      linear-gradient(-45deg, #dde3ec 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #dde3ec 75%),
      linear-gradient(-45deg, transparent 75%, #dde3ec 75%);
    background-position:
      0 0,
      0 10px,
      10px -10px,
      -10px 0;
    background-size: 20px 20px;
  }

  .canvas-viewport.tool-draw {
    cursor: crosshair;
  }

  .canvas-viewport.tool-pan {
    cursor: grab;
  }

  .canvas-viewport.tool-pan:active {
    cursor: grabbing;
  }

  .image-surface {
    position: absolute;
    z-index: 2;
    transform-origin: 0 0;
    overflow: visible;
    contain: layout style;
    box-shadow:
      0 0 0 1px rgb(15 23 42 / 13%),
      0 12px 30px rgb(15 23 42 / 14%);
  }

  .canvas-image {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
    user-select: none;
    -webkit-user-drag: none;
  }

  .annotation-layer {
    position: absolute;
    inset: 0;
    overflow: visible;
  }

  .annotation-box {
    position: absolute;
    box-sizing: border-box;
    border-style: solid;
    cursor: move;
    pointer-events: auto;
    transition: box-shadow 90ms ease;
  }

  .canvas-viewport.tool-draw .annotation-box {
    cursor: crosshair;
  }

  .annotation-box.selected {
    box-shadow:
      0 0 0 1px #fff,
      0 0 0 3px rgb(37 99 235 / 42%);
  }

  .annotation-box.draft {
    border: 2px dashed #2563eb;
    background: rgb(37 99 235 / 14%);
    pointer-events: none;
  }

  .annotation-label {
    position: absolute;
    top: 0;
    left: 0;
    max-width: max(120px, 100%);
    overflow: hidden;
    color: #fff;
    font-weight: 720;
    line-height: 1.2;
    letter-spacing: 0.01em;
    text-overflow: ellipsis;
    text-shadow: 0 1px 1px rgb(15 23 42 / 20%);
    transform: translateY(-100%);
    white-space: nowrap;
  }

  .viewport-scale-pill {
    position: absolute;
    z-index: 4;
    top: 10px;
    right: 12px;
    min-width: 54px;
    padding: 5px 11px;
    border: 1px solid #dce2eb;
    border-radius: 999px;
    background: rgb(255 255 255 / 94%);
    box-shadow: 0 2px 5px rgb(15 23 42 / 7%);
    color: #354156;
    font-size: 11px;
    font-weight: 720;
    text-align: center;
    font-variant-numeric: tabular-nums;
    backdrop-filter: blur(5px);
  }

  .canvas-help {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: 12px;
    max-width: calc(100% - 32px);
    padding: 8px 14px;
    border-radius: 999px;
    background: rgb(28 37 52 / 92%);
    box-shadow: 0 4px 11px rgb(15 23 42 / 18%);
    color: #fff;
    font-size: 11.5px;
    font-weight: 520;
    text-align: center;
    transform: translateX(-50%);
    white-space: nowrap;
    pointer-events: none;
  }

  .toast {
    position: absolute;
    z-index: 10;
    left: 50%;
    bottom: 48px;
    max-width: calc(100% - 28px);
    padding: 9px 14px;
    border-radius: 8px;
    background: rgb(20 28 40 / 94%);
    box-shadow: 0 5px 16px rgb(15 23 42 / 24%);
    color: #fff;
    font-size: 12px;
    text-align: center;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .empty-state {
    position: absolute;
    z-index: 3;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 28px;
    text-align: center;
  }

  .empty-mark {
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    margin-bottom: 14px;
    border: 1px solid #cbd5e3;
    border-radius: 17px;
    color: #58708f;
    background: rgb(255 255 255 / 78%);
    box-shadow: 0 8px 20px rgb(15 23 42 / 8%);
  }

  .empty-mark svg {
    width: 32px;
    height: 32px;
  }

  .empty-state h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 720;
    letter-spacing: -0.02em;
  }

  .empty-state p {
    max-width: 460px;
    margin: 7px 0 16px;
    color: #64748b;
    font-size: 12.5px;
    line-height: 1.55;
  }

  .empty-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .status-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 27px;
    padding: 3px 10px;
    border-top: 1px solid #dfe4ec;
    background: #f7f9fc;
    color: #667085;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .status-main,
  .status-side {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    overflow: hidden;
  }

  .status-main > span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .status-separator {
    color: #b3bdcc;
  }

  .save-indicator {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #15803d;
    font-weight: 580;
  }

  .save-indicator.saving {
    color: #a16207;
  }

  .save-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #22c55e;
    box-shadow: 0 0 0 2px rgb(34 197 94 / 15%);
  }

  .save-indicator.saving .save-dot {
    background: #eab308;
  }

  .shortcut-hint {
    color: #8a96a8;
  }
`;

const responsiveStyles = css`
  @media (max-width: 1280px) {
    .brand {
      flex-basis: 220px;
    }

    .toolbar {
      gap: 8px;
    }

    .toolbar-actions {
      gap: 5px;
    }

    .action-button {
      padding-inline: 9px;
    }
  }

  @media (max-width: 980px) {
    .workspace {
      grid-template-columns: 252px minmax(0, 1fr);
    }

    .brand {
      flex-basis: 210px;
    }

    .brand p {
      display: none;
    }

    .tool-button {
      padding-inline: 8px;
    }
  }

  @media (max-width: 760px) {
    :host {
      height: auto;
      min-height: 100dvh;
    }

    .app-shell {
      min-height: 100dvh;
      overflow: visible;
    }

    .toolbar {
      align-items: flex-start;
      flex-direction: column;
      gap: 8px;
      padding: 9px 8px;
    }

    .brand {
      flex-basis: auto;
      width: 100%;
    }

    .brand h1 {
      font-size: 17px;
    }

    .brand p {
      display: block;
    }

    .toolbar-actions {
      width: 100%;
      gap: 5px;
    }

    .action-button,
    .tool-button,
    .small-button {
      font-size: 12px;
    }

    .action-button {
      min-height: 32px;
      padding-inline: 9px;
    }

    .action-button.compact {
      min-width: 48px;
    }

    .tool-group,
    .zoom-group {
      min-height: 38px;
    }

    .workspace {
      display: flex;
      flex: 0 0 auto;
      flex-direction: column;
      gap: 8px;
      padding: 6px;
      min-height: auto;
    }

    .canvas-panel {
      order: 1;
      width: 100%;
      height: 340px;
      min-height: 340px;
    }

    .left-rail {
      order: 2;
      width: 100%;
      overflow: visible;
    }

    .canvas-help {
      bottom: 8px;
      max-width: calc(100% - 16px);
      padding: 7px 10px;
      font-size: 10px;
      white-space: normal;
    }

    .toast {
      bottom: 48px;
      font-size: 11px;
    }

    .status-bar {
      position: sticky;
      z-index: 30;
      bottom: 0;
      flex-wrap: wrap;
      gap: 3px 10px;
      padding: 5px 8px;
      white-space: normal;
    }

    .status-main,
    .status-side {
      flex-wrap: wrap;
      gap: 3px 6px;
    }

    .shortcut-hint {
      display: none;
    }
  }

  @media (max-width: 430px) {
    .toolbar-actions {
      gap: 4px;
    }

    .action-button,
    .small-button {
      padding-inline: 8px;
    }

    .tool-button {
      padding-inline: 7px;
    }

    .tool-button svg {
      width: 14px;
      height: 14px;
    }

    .zoom-readout {
      width: 50px;
    }

    .canvas-panel {
      height: 300px;
      min-height: 300px;
    }

    .panel {
      padding: 12px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      scroll-behavior: auto !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export const appStyles = [
  baseStyles,
  layoutStyles,
  canvasStyles,
  responsiveStyles,
];
