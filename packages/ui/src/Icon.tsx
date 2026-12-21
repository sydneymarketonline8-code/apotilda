/** Minimal original line icons (24×24, stroke). Decorative unless `label` is given. */
const paths = {
  search: "M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Zm5.3-2.2L21 21",
  cart: "M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1M9.5 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  user: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9c.8-4 4-6 8-6s7.2 2 8 6",
  home: "M3 11 12 4l9 7M5.5 9.5V20h13V9.5",
  rx: "M6 3h7a4 4 0 0 1 0 8H6V3Zm0 8v10m5-10 8 10m0-6-6 6",
  chat: "M4 5h16v11H9l-5 4V5Z",
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z",
  truck: "M2 6h12v10H2zM14 10h4l3 3v3h-7M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "m9 6 6 6-6 6",
  chevronDown: "m6 9 6 6 6-6",
  back: "m15 6-6 6 6 6",
  pause: "M8 5v14M16 5v14",
  play: "M7 5l12 7-12 7V5Z",
  check: "m5 12 5 5 9-10",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-11v6m0-9v.5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2",
  card: "M3 6h18v12H3zM3 10h18",
  paper: "M6 3h9l4 4v14H6V3Zm9 0v4h4M9 12h7M9 16h7",
  snow: "M12 2v20M4 6l16 12M20 6 4 18",
  shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z",
  star: "m12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8L12 3Z",
  sparkle: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6",
  pill: "M8.5 15.5 15.5 8.5M10 20a6 6 0 0 1-6-6l.1-.6 9.4-9.4.6-.1a6 6 0 0 1 6 6L10 20Z",
  leaf: "M5 19c0-9 6-14 15-14 0 9-5 15-14 15m0-1 7-7",
  gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7S10 3 8 4s0 3 4 3m0 0s2-4 4-3 0 3-4 3",
  doctor: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21c0-4 3-6 7-6s7 2 7 6M16 16v3m-1.5-1.5h3",
  calc: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  repeat: "M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  phoneApp: "M7 2h10v20H7zM11 18h2",
  interaction: "M7 7a4 4 0 1 0 0 .01M17 17a4 4 0 1 0 0 .01M10 10l4 4",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 24, label, className }: { name: IconName; size?: number; label?: string; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
