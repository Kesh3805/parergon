/** The few marks the catalog draws, on one 16px grid with one stroke. Always beside words, never instead of them. */
const PATHS = {
  up: "M4.5 11.5l7-7M5.5 4.5h6v6",
  down: "M4.5 4.5l7 7M11.5 5.5v6h-6",
  flat: "M3.5 8h9",
  plus: "M3.5 8h9M8 3.5v9",
  check: "M4 8.4l2.7 2.7L12 5.4",
  cross: "M5 5l6 6M11 5l-6 6",
  table: "M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6",
  info: "M8 14A6 6 0 108 2a6 6 0 000 12zM8 7.5v3.5M8 5v.01",
  success: "M8 14A6 6 0 108 2a6 6 0 000 12zM5.5 8.2l1.8 1.8 3.2-3.8",
  warning: "M8 2.5l6 11H2zM8 6.5v3.2M8 11.6v.01",
  danger: "M8 14A6 6 0 108 2a6 6 0 000 12zM8 4.8v3.8M8 11v.01",
  todo: "M8 14A6 6 0 108 2a6 6 0 000 12z",
} as const;

export function Icon({ name }: { readonly name: keyof typeof PATHS }) {
  return (
    <svg className="prg-icon" data-icon={name} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
