function Icon({ name, size = 18, strokeWidth = 1.8, className = "" }) {
  const paths = {
    logo: (
      <>
        <circle cx="6" cy="6" r="2.4" />
        <circle cx="18" cy="6" r="2.4" />
        <circle cx="12" cy="18" r="2.4" />
        <path d="M8.2 7.2 10.8 16M15.8 7.2 13.2 16M8.4 6h7.2" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.3" />
        <path d="m15.5 15.5 4.2 4.2" />
      </>
    ),
    export: (
      <>
        <path d="M12 3v12m0-12 4 4m-4-4L8 7" />
        <path d="M5 13v5.5c0 .8.7 1.5 1.5 1.5h11c.8 0 1.5-.7 1.5-1.5V13" />
      </>
    ),
    history: (
      <>
        <path d="M4.2 9A8 8 0 1 1 5 16.5" />
        <path d="M4 4v5h5M12 7.5V12l3 2" />
      </>
    ),
    merge: (
      <>
        <path d="M5 5v3.5c0 2 1.5 3.5 3.5 3.5H15" />
        <path d="M19 5v3.5c0 2-1.5 3.5-3.5 3.5H9" />
        <path d="m12.5 9.5 2.5 2.5-2.5 2.5" />
        <circle cx="4.5" cy="4.5" r="1.8" />
        <circle cx="19.5" cy="4.5" r="1.8" />
      </>
    ),
    split: (
      <>
        <path d="M5 4.5v3c0 2 1.5 3.5 3.5 3.5h7" />
        <path d="M5 19.5v-3c0-2 1.5-3.5 3.5-3.5h7" />
        <path d="m13 8.5 2.5 2.5-2.5 2.5M13 13.5l2.5 2.5-2.5 2.5" />
        <circle cx="4.5" cy="3.8" r="1.5" />
        <circle cx="4.5" cy="20.2" r="1.5" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    fit: (
      <>
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
      </>
    ),
    chevron: <path d="m9 6 6 6-6 6" />,
    check: <path d="m5 12 4.2 4L19 6.5" />,
    database: (
      <>
        <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
        <path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
        <path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
      </>
    ),
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 7.8v.2" />
      </>
    ),
    reset: (
      <>
        <path d="M4.5 9A8 8 0 1 1 5 16" />
        <path d="M4 4.5V9h4.5" />
      </>
    ),
    book: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
        <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
    >
      {paths[name] ?? null}
    </svg>
  );
}

export default Icon;
