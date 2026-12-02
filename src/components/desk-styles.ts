export const deskStyles = `
  :host {
    display: block;
    min-height: 100vh;
    color: #1c2924;
  }
  * { box-sizing: border-box; }
  button, input, textarea, select { font: inherit; }
  button { color: inherit; }
  .shell {
    min-height: 100vh;
    background:
      linear-gradient(90deg, rgba(62, 75, 62, 0.025) 1px, transparent 1px),
      linear-gradient(rgba(62, 75, 62, 0.025) 1px, transparent 1px);
    background-size: 32px 32px;
  }
  .topbar {
    border-bottom: 1px solid rgba(83, 89, 76, 0.16);
    background: rgba(243, 240, 232, 0.83);
    backdrop-filter: blur(14px);
  }
  .topbar-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    width: min(1480px, calc(100% - 44px));
    min-height: 66px;
    margin: 0 auto;
  }
  .brand { display: flex; align-items: center; gap: 11px; }
  .brand-mark {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: #193e30;
    color: #dceba9;
    box-shadow: inset 0 0 0 1px rgba(255,255,255,0.12), 0 5px 14px rgba(30, 55, 42, 0.2);
  }
  .brand-mark svg { width: 19px; height: 19px; }
  .brand-copy strong {
    display: block;
    color: #1b2b22;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: 16px;
    line-height: 1.1;
  }
  .brand-copy span {
    display: block;
    margin-top: 3px;
    color: #7e877c;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7px;
    font-weight: 650;
    letter-spacing: 0.16em;
  }
  .top-actions { display: flex; align-items: center; gap: 9px; }
  .local-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 27px;
    padding: 0 9px;
    border: 1px solid #d3d9ca;
    border-radius: 999px;
    background: #eef2e7;
    color: #53664f;
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .local-pill::before {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #6e9367;
    box-shadow: 0 0 0 3px rgba(110, 147, 103, 0.13);
    content: "";
  }
  .tab-button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 29px;
    padding: 0 9px;
    border: 1px solid #d5d0c4;
    border-radius: 7px;
    background: #faf8f1;
    color: #606a60;
    font-size: 8px;
    font-weight: 700;
    cursor: pointer;
  }
  .tab-button svg { width: 12px; height: 12px; }
  .tab-button:hover { background: #f1eee4; }
  .identity {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 38px;
    padding: 4px 5px 4px 4px;
    border: 1px solid #d8d3c7;
    border-radius: 10px;
    background: rgba(253, 252, 247, 0.82);
  }
  .avatar {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: #dfe7d3;
    color: #3b5b3e;
    font-size: 10px;
    font-weight: 800;
  }
  .identity-copy { display: grid; gap: 1px; }
  .identity-copy select {
    max-width: 64px;
    padding: 0;
    border: 0;
    background: transparent;
    color: #33423a;
    font-size: 10px;
    font-weight: 750;
    outline: none;
    cursor: pointer;
  }
  .identity-copy span {
    color: #9a9e95;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7px;
    letter-spacing: 0.05em;
  }
  main {
    width: min(1480px, calc(100% - 44px));
    margin: 0 auto;
    padding: 22px 0 30px;
  }
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    align-items: stretch;
    gap: 24px;
    margin-bottom: 18px;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    color: #6f7b6e;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .eyebrow::before {
    width: 24px;
    height: 1px;
    background: #9ca894;
    content: "";
  }
  h1 {
    max-width: 720px;
    margin: 0;
    color: #18261e;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: clamp(34px, 3.45vw, 48px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.045em;
  }
  h1 em { color: #416f50; font-style: normal; }
  .hero-copy {
    max-width: 600px;
    margin: 10px 0 0;
    color: #69736a;
    font-size: 10px;
    line-height: 1.65;
  }
  .hero-copy strong { color: #405047; font-weight: 700; }
  .state-card {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 136px;
    padding: 16px 17px;
    border: 1px solid #24483a;
    border-radius: 15px;
    background:
      radial-gradient(circle at 100% 0%, rgba(177, 204, 124, 0.22), transparent 13rem),
      linear-gradient(135deg, #1b3b2e, #183126);
    color: #f4f4e9;
    box-shadow: 0 16px 38px rgba(28, 55, 40, 0.18);
    overflow: hidden;
  }
  .state-card::after {
    position: absolute;
    right: -20px;
    bottom: -40px;
    width: 130px;
    height: 130px;
    border: 1px solid rgba(219, 235, 169, 0.12);
    border-radius: 50%;
    box-shadow: 0 0 0 24px rgba(219, 235, 169, 0.025), 0 0 0 48px rgba(219, 235, 169, 0.02);
    content: "";
  }
  .state-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .state-label {
    color: #a8bb9d;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7px;
    font-weight: 700;
    letter-spacing: 0.13em;
  }
  .live-clock {
    color: #b8c7ae;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 9px;
    font-variant-numeric: tabular-nums;
  }
  .state-main { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; }
  .state-title {
    margin: 5px 0 2px;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: 23px;
    font-weight: 700;
    line-height: 1.1;
  }
  .state-title .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 7px;
    border-radius: 50%;
    background: #c0dc82;
    box-shadow: 0 0 0 4px rgba(192, 220, 130, 0.12);
    vertical-align: 3px;
  }
  .state-title.is-locked .dot { background: #e0a07c; box-shadow: 0 0 0 4px rgba(224, 160, 124, 0.12); }
  .state-sub { color: #9db19c; font-size: 8px; line-height: 1.45; }
  .state-sub strong { color: #d9e5c2; }
  .lock-timer {
    color: #d6e7b0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 18px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }
  .state-metrics {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    margin-top: 11px;
    padding-top: 10px;
    border-top: 1px solid rgba(219, 235, 169, 0.12);
  }
  .metric span {
    display: block;
    color: #91a590;
    font-size: 7px;
    letter-spacing: 0.06em;
  }
  .metric strong {
    display: block;
    margin-top: 2px;
    color: #eff3e3;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .workspace {
    display: grid;
    grid-template-columns: minmax(290px, 0.94fr) minmax(325px, 1fr) minmax(295px, 0.86fr);
    align-items: stretch;
    gap: 14px;
  }
  .audit-wrap { margin-top: 14px; }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 13px 3px 0;
    color: #92988f;
    font-size: 8px;
    line-height: 1.5;
  }
  .foot code {
    color: #6f7a70;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7px;
  }
  .toast {
    position: fixed;
    z-index: 30;
    right: 24px;
    bottom: 24px;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: min(360px, calc(100vw - 32px));
    padding: 11px 13px;
    border: 1px solid #d5d1c4;
    border-radius: 10px;
    background: #fbfaf4;
    color: #445149;
    box-shadow: 0 18px 48px rgba(35, 44, 36, 0.2);
    font-size: 10px;
    line-height: 1.5;
    opacity: 0;
    transform: translateY(8px);
    pointer-events: none;
    transition: 180ms ease;
  }
  .toast.is-visible { opacity: 1; transform: none; }
  .toast svg { width: 15px; height: 15px; flex: 0 0 auto; margin-top: 1px; color: #4a7353; }
  .toast.warn { border-color: #e0c8b9; background: #fcf2eb; color: #744735; }
  .toast.warn svg { color: #a45e3d; }
  .toast.error { border-color: #dfbdb0; background: #fbede7; color: #7a3f2c; }
  .toast.error svg { color: #9d4e32; }
  @media (max-width: 1180px) {
    .workspace { grid-template-columns: minmax(300px, 0.95fr) minmax(340px, 1.05fr); }
    .workspace freeze-request-queue { grid-column: 1 / -1; }
  }
  @media (max-width: 860px) {
    .hero { grid-template-columns: 1fr; }
    .state-card { min-height: 126px; }
    .workspace { grid-template-columns: 1fr; }
    .workspace freeze-request-queue { grid-column: auto; }
    .topbar-inner, main { width: min(100% - 28px, 1480px); }
    .local-pill { display: none; }
  }
  @media (max-width: 620px) {
    .top-actions { gap: 5px; }
    .tab-button span { display: none; }
    .identity-copy span { display: none; }
    main { padding-top: 17px; }
    h1 { font-size: 34px; }
    .hero { gap: 15px; }
    .foot { align-items: flex-start; flex-direction: column; gap: 4px; }
  }
`;
