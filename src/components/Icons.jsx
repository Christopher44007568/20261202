const paths = {
  play: <path d="M8 5.5v13l10-6.5-10-6.5Z" />,
  manual: (
    <>
      <path d="M7 20h10a2 2 0 0 0 2-2V8l-5-4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z" />
      <path d="M14 4v4h4M8.5 13h7M8.5 16.5H12" />
    </>
  ),
  split: (
    <>
      <path d="M5 12h4M9 12c4.5 0 4.5-6 9-6h1M9 12c4.5 0 4.5 6 9 6h1" />
      <path d="m17 3 3 3-3 3M17 15l3 3-3 3" />
    </>
  ),
  merge: (
    <>
      <path d="M5 5h3c4.5 0 4.5 7 9 7h2M5 19h3c4.5 0 4.5-7 9-7h2" />
      <path d="m16 9 3 3-3 3" />
    </>
  ),
  cancel: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </>
  ),
  end: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.5 12 2.3 2.3 4.7-5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
    </>
  ),
  collapse: <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />,
  expand: <path d="m8 4 4 4 4-4M8 20l4-4 4 4" />,
  alert: (
    <>
      <path d="M12 3 2.8 20h18.4L12 3Z" />
      <path d="M12 9v5M12 17.2v.1" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 2.7 2.7L16.5 9" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.8v.1" />
    </>
  ),
  fit: (
    <>
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    </>
  ),
  zoomIn: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4 4M10.5 7.5v6M7.5 10.5h6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4 4M7.5 10.5h6" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12M7 10l5 5 5-5M5 20h14" />
    </>
  ),
  reset: (
    <>
      <path d="M4 8V4h4M4.5 4.5A9 9 0 1 1 3 14" />
      <path d="M4 4h5" />
    </>
  ),
  link: (
    <>
      <path d="M9.5 14.5 14.5 9M8 17H6a4 4 0 0 1 0-8h3M16 7h2a4 4 0 0 1 0 8h-3" />
    </>
  ),
  branch: (
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="8" r="2" />
      <path d="M6 7v10M6 12c0-3 5-2 9-4" />
    </>
  ),
  chevron: <path d="m8 10 4 4 4-4" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  spark: (
    <>
      <path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" />
      <path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z" />
    </>
  ),
}

export default function Icon({ name, size = 18, strokeWidth = 1.8, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] ?? paths.info}
    </svg>
  )
}
