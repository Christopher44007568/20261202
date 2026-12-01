import type { SVGProps } from 'react';

export type IconName =
  | 'search'
  | 'plus'
  | 'link'
  | 'shield'
  | 'alert'
  | 'check'
  | 'clock'
  | 'database'
  | 'spark'
  | 'circle'
  | 'file'
  | 'chevron'
  | 'x'
  | 'trash'
  | 'layers'
  | 'download'
  | 'info'
  | 'refresh'
  | 'zoom-in'
  | 'zoom-out'
  | 'arrow-right'
  | 'save'
  | 'history'
  | 'eye'
  | 'target';

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {name === 'search' && (
        <>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </>
      )}
      {name === 'plus' && (
        <>
          <path d="M12 5v14M5 12h14" />
        </>
      )}
      {name === 'link' && (
        <>
          <path d="M10 13.8a4 4 0 0 0 5.6 0l2.1-2.1a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
          <path d="M14 10.2a4 4 0 0 0-5.6 0l-2.1 2.1a4 4 0 0 0 5.7 5.7l1.2-1.2" />
        </>
      )}
      {name === 'shield' && (
        <>
          <path d="M12 3 5 6v5c0 4.6 3 7.8 7 10 4-2.2 7-5.4 7-10V6l-7-3Z" />
          <path d="m9 12 2 2 4-4" />
        </>
      )}
      {name === 'alert' && (
        <>
          <path d="M12 4 3.4 19h17.2L12 4Z" />
          <path d="M12 9v4M12 16.5h.01" />
        </>
      )}
      {name === 'check' && <path d="m5 12 4 4L19 6" />}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === 'database' && (
        <>
          <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
          <path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
          <path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
        </>
      )}
      {name === 'spark' && (
        <>
          <path d="m12 3 1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8-4.8-1.7 4.8-1.7L12 3Z" />
          <path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
        </>
      )}
      {name === 'circle' && <circle cx="12" cy="12" r="7.5" />}
      {name === 'file' && (
        <>
          <path d="M6 3.5h8l4 4V20H6V3.5Z" />
          <path d="M14 3.5v4h4M9 12h6M9 15.5h5" />
        </>
      )}
      {name === 'chevron' && <path d="m7 9.5 5 5 5-5" />}
      {name === 'x' && <path d="M6 6l12 12M18 6 6 18" />}
      {name === 'trash' && (
        <>
          <path d="M4.5 7h15M9 4h6l1 3H8l1-3ZM7 7l1 13h8l1-13" />
          <path d="M10 11v5M14 11v5" />
        </>
      )}
      {name === 'layers' && (
        <>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
        </>
      )}
      {name === 'download' && (
        <>
          <path d="M12 3v12m-4-4 4 4 4-4" />
          <path d="M5 19h14" />
        </>
      )}
      {name === 'info' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11v5M12 8h.01" />
        </>
      )}
      {name === 'refresh' && (
        <>
          <path d="M20 7v5h-5" />
          <path d="M19 12a7 7 0 1 0-2 5" />
        </>
      )}
      {name === 'zoom-in' && (
        <>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15 15 4.5 4.5M10.5 8v5M8 10.5h5" />
        </>
      )}
      {name === 'zoom-out' && (
        <>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15 15 4.5 4.5M8 10.5h5" />
        </>
      )}
      {name === 'arrow-right' && <path d="M4 12h15m-5-5 5 5-5 5" />}
      {name === 'save' && (
        <>
          <path d="M4 4h13l3 3v13H4V4Z" />
          <path d="M8 4v6h8V4M8 20v-6h8v6" />
        </>
      )}
      {name === 'history' && (
        <>
          <path d="M4 12a8 8 0 1 0 2-5.3L4 9" />
          <path d="M4 4v5h5M12 8v5l3 2" />
        </>
      )}
      {name === 'eye' && (
        <>
          <path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
      {name === 'target' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5" />
        </>
      )}
    </svg>
  );
}
