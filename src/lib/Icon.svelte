<script lang="ts">
  interface Props {
    name: keyof typeof paths;
    size?: number;
    strokeWidth?: number;
  }

  let { name, size = 18, strokeWidth = 1.8 }: Props = $props();

  const paths = {
    book: [
      'M4 19.5A2.5 2.5 0 0 1 6.5 17H20',
      'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z'
    ],
    history: [
      'M3 12a9 9 0 1 0 3-6.7L3 8',
      'M3 3v5h5',
      'M12 7v5l3 2'
    ],
    download: [
      'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
      'm7 10 5 5 5-5',
      'M12 15V3'
    ],
    plus: ['M12 5v14', 'M5 12h14'],
    check: ['m5 12 4 4L19 6'],
    x: ['M18 6 6 18', 'm6 6 12 12'],
    edit: [
      'M12 20h9',
      'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'
    ],
    rotate: [
      'M3 12a9 9 0 1 0 3-6.7L3 8',
      'M3 3v5h5'
    ],
    trash: [
      'M3 6h18',
      'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
      'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
      'M10 11v6',
      'M14 11v6'
    ],
    chevronRight: ['m9 18 6-6-6-6'],
    chevronDown: ['m6 9 6 6 6-6'],
    message: [
      'M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z'
    ],
    tag: [
      'M12 2H2v10l9.3 9.3a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z',
      'M7 7h.01'
    ],
    help: [
      'M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4',
      'M12 18h.01',
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z'
    ],
    pen: [
      'M15 4 20 9',
      'M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11Z'
    ],
    lock: [
      'M5 11h14v10H5z',
      'M8 11V7a4 4 0 0 1 8 0v4'
    ],
    wifiOff: [
      'm2 2 20 20',
      'M8.5 8.5a5 5 0 0 1 7 0',
      'M5 5a10 10 0 0 1 14 0',
      'M8.5 15.5a5 5 0 0 1 7 0',
      'M12 20h.01'
    ],
    arrowRight: ['M5 12h14', 'm13 6 6 6-6 6'],
    layers: [
      'm12 2 9 5-9 5-9-5Z',
      'm3 12 9 5 9-5',
      'm3 17 9 5 9-5'
    ],
    clock: [
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
      'M12 6v6l4 2'
    ],
    alert: [
      'M10.3 3.6 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z',
      'M12 9v4',
      'M12 17h.01'
    ],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.3-4.3'],
    more: ['M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z', 'M19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z', 'M5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'],
    filter: ['M4 5h16', 'M7 12h10', 'M10 19h4'],
    globe: [
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
      'M2 12h20',
      'M12 2a15.3 15.3 0 0 1 0 20',
      'M12 2a15.3 15.3 0 0 0 0 20'
    ],
    spark: [
      'm12 3-1.9 5.1L5 10l5.1 1.9L12 17l1.9-5.1L19 10l-5.1-1.9Z',
      'M5 3v4',
      'M3 5h4',
      'M19 17v4',
      'M17 19h4'
    ]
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
>
  {#each paths[name] as path}
    <path d={path} />
  {/each}
</svg>
