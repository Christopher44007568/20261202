import { html, type TemplateResult } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

export type IconName =
  | 'chain'
  | 'dashboard'
  | 'alert'
  | 'package'
  | 'search'
  | 'bell'
  | 'plus'
  | 'merge'
  | 'download'
  | 'upload'
  | 'clock'
  | 'pin'
  | 'edit'
  | 'check'
  | 'shield'
  | 'users'
  | 'copy'
  | 'arrow'
  | 'close'
  | 'sample'
  | 'spark'
  | 'offline'
  | 'file'
  | 'refresh'
  | 'chevron'
  | 'temp'
  | 'calendar'
  | 'filter'
  | 'more'
  | 'x-circle';

const paths: Record<IconName, string> = {
  chain:
    '<path d="M9.5 14.5l5-5"/><path d="M7.2 17.8l-1 1a3.5 3.5 0 0 1-5-5l3.4-3.4a3.5 3.5 0 0 1 5 0"/><path d="M16.8 6.2l1-1a3.5 3.5 0 0 1 5 5l-3.4 3.4a3.5 3.5 0 0 1-5 0"/>',
  dashboard:
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  alert:
    '<path d="M10.3 3.7 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  package:
    '<path d="m21 8-9 5-9-5"/><path d="M3 8l9-5 9 5v9l-9 5-9-5V8Z"/><path d="M12 13v9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  bell:
    '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  merge:
    '<path d="M6 3v5a4 4 0 0 0 4 4h8"/><path d="m15 8 3 3-3 3"/><path d="M6 21v-5a4 4 0 0 1 4-4"/>',
  download:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin:
    '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  edit:
    '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  shield:
    '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  copy:
    '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  sample:
    '<path d="M8 2h8"/><path d="M9 2v5.3a5 5 0 0 0-.7 2.6V20a2 2 0 0 0 2 2h3.4a2 2 0 0 0 2-2v-10a5 5 0 0 0-.7-2.6V2"/><path d="M8.3 14h7.4"/>',
  spark:
    '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
  offline:
    '<path d="M3 3l18 18"/><path d="M8.5 8.5A7 7 0 0 1 19 12"/><path d="M5 12a9.7 9.7 0 0 1 1.7-2.2"/><path d="M8.7 15.3a4.7 4.7 0 0 1 6.6 0"/><path d="M12 19h.01"/>',
  file:
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
  refresh:
    '<path d="M20 7h-5V2"/><path d="M20 7a9 9 0 1 0 1 7"/><path d="M4 17h5v5"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  temp:
    '<path d="M14 14.8V5a3 3 0 0 0-6 0v9.8a5 5 0 1 0 6 0Z"/><path d="M11 9v8"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  filter: '<path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  'x-circle':
    '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
};

export function icon(name: IconName, size = 18, className = ''): TemplateResult {
  return html`<svg
    class="app-icon ${className}"
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >${unsafeSVG(paths[name])}</svg>`;
}
