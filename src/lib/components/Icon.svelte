<script>
  export let name = 'network';
  export let size = 18;
  export let strokeWidth = 1.8;

  const icons = {
    network:
      '<circle cx="5" cy="5" r="2.2"/><circle cx="19" cy="6" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M7.1 4.9l9.8.8M6.2 6.8l4.7 10.2M17.8 8l-4.7 9"/>',
    upload:
      '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M5 15v3.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V15"/>',
    download:
      '<path d="M12 4v12m0 0l-4.5-4.5M12 16l4.5-4.5"/><path d="M5 15v3.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V15"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    merge:
      '<circle cx="6" cy="6" r="2.3"/><circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="12" r="2.3"/><path d="M8.2 7.1L15.8 11M8.2 16.9L15.8 13"/>',
    split:
      '<circle cx="18" cy="6" r="2.2"/><circle cx="18" cy="18" r="2.2"/><circle cx="6" cy="12" r="2.2"/><path d="M8.1 11.2l7.8-4.4M8.1 12.8l7.8 4.4"/>',
    cluster:
      '<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="6" r="2.2"/><circle cx="16" cy="17" r="2.8"/><circle cx="6" cy="17" r="1.8"/><path d="M9.1 6.7l5.7-.4M8 9.1l6.3 5.8M7.6 15.5l-1.2.1M15.1 8.2l.2 6.1"/>',
    uncited:
      '<circle cx="12" cy="12" r="8.5" stroke-dasharray="2.6 3"/><path d="M12 7.5v5M12 16.2v.3"/>',
    book:
      '<path d="M4.5 5.5A2.5 2.5 0 017 3h12.5v16H7a2.5 2.5 0 00-2.5 2.5z"/><path d="M4.5 18.5V5.5M8 7.5h7M8 11h5"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>',
    zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>',
    focus: '<path d="M8 3H4a1 1 0 00-1 1v4M16 3h4a1 1 0 011 1v4M8 21H4a1 1 0 01-1-1v-4M16 21h4a1 1 0 001-1v-4"/><circle cx="12" cy="12" r="3"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M4.5 12.5l5 5 10-11"/>',
    warning:
      '<path d="M12 3.5L22 20H2z"/><path d="M12 9v4.5M12 17v.4"/>',
    file: '<path d="M6 2.8h7l5 5V21H6z"/><path d="M13 2.8V8h5M9 12h6M9 16h6"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5.5a.5.5 0 01-.5.5h-13a.5.5 0 01-.5-.5v-13a.5.5 0 01.5-.5H11"/>',
    copy:
      '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/>',
    arrowUp: '<path d="M12 20V5m0 0l-6 6m6-6l6 6"/>',
    arrowDown: '<path d="M12 4v15m0 0l6-6m-6 6l-6-6"/>',
    layers:
      '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>',
    sparkle:
      '<path d="M12 2.8l1.8 5.4L19 10l-5.2 1.8L12 17.2l-1.8-5.4L5 10l5.2-1.8z"/><path d="M19 16.5l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7z"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M18.5 10A7 7 0 006.2 6.2L4 8M5.5 14A7 7 0 0017.8 17.8L20 16"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.2"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.2-2.8 7.6-7 9.5-4.2-1.9-7-5.3-7-9.5V6z"/><path d="M9 12l2 2 4-4.5"/>'
  };
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {@html icons[name] ?? icons.network}
</svg>
