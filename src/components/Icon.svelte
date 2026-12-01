<script lang="ts">
  export let name: string;
  export let size = 18;
  export let strokeWidth = 1.8;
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
>
  {#if name === 'package'}
    <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="m4.4 7.6 7.6 4.3 7.6-4.3M12 12v9" />
    <path d="m8 5.2 8 4.5" />
  {:else if name === 'upload'}
    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
    <path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
  {:else if name === 'download'}
    <path d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5" />
    <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
  {:else if name === 'search'}
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'minus'}
    <path d="M5 12h14" />
  {:else if name === 'fit'}
    <path d="M8 3H4a1 1 0 0 0-1 1v4M16 3h4a1 1 0 0 1 1 1v4M8 21H4a1 1 0 0 1-1-1v-4M16 21h4a1 1 0 0 0 1-1v-4" />
  {:else if name === 'chevron-down'}
    <path d="m7 10 5 5 5-5" />
  {:else if name === 'chevron-right'}
    <path d="m10 7 5 5-5 5" />
  {:else if name === 'chevron-up'}
    <path d="m7 14 5-5 5 5" />
  {:else if name === 'warning'}
    <path d="M10.3 4.3 2.8 17.2A2 2 0 0 0 4.5 20h15a2 2 0 0 0 1.7-2.8L13.7 4.3a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4.5M12 17h.01" />
  {:else if name === 'cycle'}
    <path d="M20 7a9 9 0 0 0-14.9-2L3 7" />
    <path d="M3 3v4h4M4 17a9 9 0 0 0 14.9 2l2.1-2" />
    <path d="M21 21v-4h-4" />
  {:else if name === 'shield'}
    <path d="M12 3 4.5 6v5.7c0 4.4 3.1 7.9 7.5 9.3 4.4-1.4 7.5-4.9 7.5-9.3V6L12 3Z" />
    <path d="m9 12 2 2 4-4" />
  {:else if name === 'trash'}
    <path d="M4 7h16M9 7V4h6v3M6.5 7l.8 13h9.4l.8-13" />
    <path d="M10 11v5M14 11v5" />
  {:else if name === 'link'}
    <path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1L11 5" />
    <path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20l1-1" />
  {:else if name === 'close'}
    <path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'layout'}
    <rect x="3" y="4" width="6" height="6" rx="1.5" />
    <rect x="15" y="3" width="6" height="5" rx="1.5" />
    <rect x="15" y="14" width="6" height="7" rx="1.5" />
    <path d="M9 7h6M18 8v6" />
  {:else if name === 'layers'}
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
  {:else if name === 'sparkles'}
    <path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z" />
    <path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14ZM5 13l.7 2.3L8 16l-2.3.7L5 19l-.7-2.3L2 16l2.3-.7L5 13Z" />
  {:else if name === 'check'}
    <path d="m5 12 4.2 4.2L19 6.5" />
  {:else if name === 'filter'}
    <path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />
  {:else if name === 'info'}
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  {:else if name === 'arrow-right'}
    <path d="M5 12h14m0 0-5-5m5 5-5 5" />
  {:else if name === 'arrow-left'}
    <path d="M19 12H5m0 0 5-5m-5 5 5 5" />
  {:else if name === 'file'}
    <path d="M6 3h8l4 4v14H6V3Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  {:else if name === 'reset'}
    <path d="M4 4v6h6" />
    <path d="M5.5 15a7.5 7.5 0 1 0 .8-7.5L4 10" />
  {:else if name === 'more'}
    <circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" />
  {:else}
    <circle cx="12" cy="12" r="8" />
  {/if}
</svg>
