import type { ReactNode } from "react";

// Icônes de Biirb, dessinées pour l'app : trait de 2 arrondi sur une grille de 24, comme le logo et Biirbou.
// Couleur du texte (currentColor) : ink, ink-soft ou accent selon l'endroit.
const ICONS = {
  home: (
    <>
      <path d="M3.5 11L12 4l8.5 7" />
      <path d="M5.5 9.5v8a3 3 0 003 3h7a3 3 0 003-3v-8" />
      <path d="M10 20.5v-5h4v5" />
    </>
  ),
  explore: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="M15.5 15.5l5 5" />
    </>
  ),
  sparkles: (
    <>
      <path d="M10 6c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" />
      <path d="M18 3c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5z" />
    </>
  ),
  chevronDown: <path d="M6 9.5l6 6 6-6" />,
  kanban: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M8.5 8v8M12 8v4.5M15.5 8v6" />
    </>
  ),
  notifications: (
    <>
      <path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15z" />
      <path d="M10 21.5h4" />
    </>
  ),
  arrowUp: <path d="M12 19.5v-15M6 10.5l6-6 6 6" />,
  edit: (
    <>
      <path d="M4 20l1-4.5L15.5 5a2.12 2.12 0 013 0l.5.5a2.12 2.12 0 010 3L8.5 19z" />
      <path d="M13.5 7l3.5 3.5" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21.5s7-6.2 7-11.5a7 7 0 00-14 0c0 5.3 7 11.5 7 11.5z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5M12 16.5h.01" />
    </>
  ),
  // Visite guidée : panneau indicateur (le guide montre le chemin), distinct du « ? » d'aide et de la bouée du support.
  tour: (
    <>
      <path d="M12 2.5v19M9 21.5h6" />
      <path d="M12 4h6.5l3 3.25-3 3.25H12" />
      <path d="M12 12H5.5l-3 3.25 3 3.25H12" />
    </>
  ),
  support: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M5.3 5.3l3.9 3.9M14.8 9.2l3.9-3.9M14.8 14.8l3.9 3.9M9.2 14.8l-3.9 3.9" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path className="icon-shackle" d="M8 10.5v-3a4 4 0 018 0v3" />
      <path d="M12 14.5v2" />
    </>
  ),
  lockOpen: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path d="M8 10.5v-3a4 4 0 017.75-1.4M12 14.5v2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8 14.5h.01M12 14.5h.01M16 14.5h.01" />
    </>
  ),
  book: (
    <>
      <path d="M2.5 4.5h5A4.5 4.5 0 0112 9v11.5a3 3 0 00-3-3H2.5z" />
      <path d="M21.5 4.5h-5A4.5 4.5 0 0012 9v11.5a3 3 0 013-3h6.5z" />
    </>
  ),
  add: <path d="M12 5v14M5 12h14" />,
  note: (
    <>
      <path d="M14.5 20.5h-8a3 3 0 01-3-3v-11a3 3 0 013-3h11a3 3 0 013 3v8z" />
      <path d="M14.5 20.5v-4a2 2 0 012-2h4M8 8.5h8M8 12h4" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 11-8-8 8.7 8.7 0 016 2.5L20 8.5" />
      <path d="M20 4v4.5h-4.5" />
    </>
  ),
  category: (
    <>
      <path d="M12 3l4 7H8z" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <circle cx="17" cy="17" r="3.5" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="3" />
      <circle cx="9" cy="9.5" r="1.75" />
      <path d="M4 18l4.5-4.5 3 3 4.5-5 4.5 4.5" />
    </>
  ),
  // Plus d'actions (menu) : trois points, trait plus épais pour rester lisibles.
  more: <path strokeWidth={3} d="M5 12h.01M12 12h.01M19 12h.01" />,
  delete: (
    <>
      <path d="M4 6.5h16M9.5 6.5V5a1.5 1.5 0 011.5-1.5h2A1.5 1.5 0 0114.5 5v1.5" />
      <path d="M6 6.5l.9 12.2a2 2 0 002 1.8h6.2a2 2 0 002-1.8L18 6.5" />
      <path d="M10 10.5v6M14 10.5v6" />
    </>
  ),
  check: <path d="M4.5 12.5l5 5 10-11" pathLength={1} />,
  send: (
    <>
      <path d="M20.5 3.5L10.5 13.5" />
      <path d="M20.5 3.5l-6 17-4-7-7-4z" />
    </>
  ),
  shield: <path d="M12 2.5l7.5 3v5.5c0 4.7-3.2 8.2-7.5 10.5-4.3-2.3-7.5-5.8-7.5-10.5V5.5z" />,
  flag: (
    <>
      <path d="M5 21.5v-18" />
      <path d="M5 4.5c2.5-1.5 4.5-1.5 7 0s4.5 1.5 7 0v9c-2.5 1.5-4.5 1.5-7 0s-4.5-1.5-7 0" />
    </>
  ),
  block: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  download: (
    <>
      <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5" />
      <path d="M4.5 16.5v2a2 2 0 002 2h11a2 2 0 002-2v-2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  arrowBack: <path d="M19.5 12h-15M10.5 6l-6 6 6 6" />,
  share: (
    <>
      <path d="M12 3v11.5M8 7l4-4 4 4" />
      <path d="M8.5 10H7a2 2 0 00-2 2v7a2 2 0 002 2h10a2 2 0 002-2v-7a2 2 0 00-2-2h-1.5" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5v-1a6 6 0 016-6h3a6 6 0 016 6v1" />
    </>
  ),
  group: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20.5v-1a5 5 0 015-5h3a5 5 0 015 5v1M15.5 4.7a3.5 3.5 0 010 6.6M18 14.6a5 5 0 013.5 4.9v1" />
    </>
  ),
  bedtime: <path d="M20 14.5A8.5 8.5 0 119.5 4a6.5 6.5 0 0010.5 10.5z" />,
  bolt: <path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z" />,
  spa: (
    <>
      <path d="M5 19.5C5 11 10 5 19.5 4.5 19 14 13 19 5 19.5z" />
      <path d="M5 19.5l8.5-8.5" />
    </>
  ),
  myLocation: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
    </>
  ),
  warning: (
    <>
      <path d="M10.3 4.2L2.9 17.5a2 2 0 001.7 3h14.8a2 2 0 001.7-3L13.7 4.2a2 2 0 00-3.4 0z" />
      <path d="M12 9.5v4M12 17h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v5.5M12 7.5h.01" />
    </>
  ),
  walk: (
    <>
      <circle cx="13.5" cy="4.5" r="1.75" />
      <path d="M12.5 8.5L11 14l3 2.5v5M11 14l-2.5 7.5M8 12.5l1.5-3.5 3-.5 2.5 3.5H18" />
    </>
  ),
  car: (
    <>
      <path d="M5 17.5H4a1.5 1.5 0 01-1.5-1.5v-3.5a2 2 0 01.6-1.4L5.5 9l1.8-3.6a2 2 0 011.8-.9h5.8a2 2 0 011.8.9L18.5 9l2.4 2.1a2 2 0 01.6 1.4V16a1.5 1.5 0 01-1.5 1.5h-1M9.5 17.5h5M5.5 9h13" />
      <circle cx="7.5" cy="17.5" r="2" />
      <circle cx="16.5" cy="17.5" r="2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  visibility: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  visibilityOff: (
    <>
      <path d="M10 5.7a9.6 9.6 0 012-.2c6 0 9.5 6.5 9.5 6.5a16.6 16.6 0 01-2.4 3.2" />
      <path d="M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 005-1.5" />
      <path d="M9.9 9.9a3 3 0 004.2 4.2" />
      <path d="M3.5 3.5l17 17" />
    </>
  ),
  heart: <path d="M12 20c-5-3.2-8.5-6.6-8.5-10.6A4.6 4.6 0 0112 7a4.6 4.6 0 018.5 2.4c0 4-3.5 7.4-8.5 10.6z" />,
  heartFilled: <path fill="currentColor" d="M12 20c-5-3.2-8.5-6.6-8.5-10.6A4.6 4.6 0 0112 7a4.6 4.6 0 018.5 2.4c0 4-3.5 7.4-8.5 10.6z" />,
  bookmarkFilled: <path fill="currentColor" d="M7.5 3.5h9a2 2 0 012 2V21l-6.5-4.5L5.5 21V5.5a2 2 0 012-2z" />,
  logout: (
    <>
      <path d="M9.5 20.5H6a2 2 0 01-2-2v-13a2 2 0 012-2h3.5" />
      <path d="M15.5 16.5L20 12l-4.5-4.5M20 12H9.5" />
    </>
  ),
  bookmark: <path d="M7.5 3.5h9a2 2 0 012 2V21l-6.5-4.5L5.5 21V5.5a2 2 0 012-2z" />,
  settings: (
    <>
      <path d="M10.05 5.28L10.66 2.59L13.34 2.59L13.95 5.28L15.37 5.87L17.7 4.4L19.6 6.3L18.13 8.63L18.72 10.05L21.41 10.66L21.41 13.34L18.72 13.95L18.13 15.37L19.6 17.7L17.7 19.6L15.37 18.13L13.95 18.72L13.34 21.41L10.66 21.41L10.05 18.72L8.63 18.13L6.3 19.6L4.4 17.7L5.87 15.37L5.28 13.95L2.59 13.34L2.59 10.66L5.28 10.05L5.87 8.63L4.4 6.3L6.3 4.4L8.63 5.87Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  train: (
    <>
      <rect x="5" y="3" width="14" height="14" rx="3.5" />
      <path d="M5 10.5h14M12 3v7.5M9 13.75h.01M15 13.75h.01M8.5 17l-2 4M15.5 17l2 4" />
    </>
  ),
  hotel: (
    <>
      <path d="M3 5v15M3 16.5h18M21 20v-6.5a3 3 0 00-3-3h-7.5v6" />
      <circle cx="6.75" cy="12.75" r="1.75" />
    </>
  ),
  restaurant: <path d="M5.5 3v6a2.5 2.5 0 005 0V3M8 3v18M17.5 21V3c-2 1.5-3 4-3 7.5V14h3" />,
  formatBold: <path d="M7 4.5h5.5a3.75 3.75 0 010 7.5H7zM7 12h6.5a4.25 4.25 0 010 8.5H7z" />,
  formatItalic: <path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15" />,
  formatUnderlined: <path d="M7 4v6.5a5 5 0 0010 0V4M5.5 20.5h13" />,
  formatListBulleted: <path d="M9 6.5h11.5M9 12h11.5M9 17.5h11.5M4 6.5h.01M4 12h.01M4 17.5h.01" />,
  formatSize: <path d="M3.5 7V5h10v2M8.5 5v14.5M6.5 19.5h4M14.5 12.5V11h6v1.5M17.5 11v8.5M16 19.5h3" />,
  wallet: (
    <>
      <rect x="3.5" y="6.5" width="17" height="14" rx="3" />
      <path d="M17 6.5v-2a1 1 0 00-1.2-1L6 5.6M20.5 10.5H17a2.25 2.25 0 000 4.5h3.5M17 12.75h.01" />
    </>
  ),
  ticket: (
    <>
      <path d="M3.5 8.5V7a2 2 0 012-2h13a2 2 0 012 2v1.5a3.5 3.5 0 000 7V17a2 2 0 01-2 2h-13a2 2 0 01-2-2v-1.5a3.5 3.5 0 000-7z" />
      <path d="M14.5 5v2M14.5 11v2M14.5 17v2" />
    </>
  ),
  table: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="3" />
      <path d="M3.5 9.5h17M3.5 15h17M10 9.5V20" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="9" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="2" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="2" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="2" />
    </>
  ),
  today: <path d="M12 3l7.5 18-7.5-4.5L4.5 21z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M19 12L21.5 12M16.95 16.95L18.72 18.72M12 19L12 21.5M7.05 16.95L5.28 18.72M5 12L2.5 12M7.05 7.05L5.28 5.28M12 5L12 2.5M16.95 7.05L18.72 5.28" />
    </>
  ),
  cloudSun: (
    <>
      <circle cx="8.5" cy="8.5" r="3" />
      <path d="M13.5 8.5L14.75 8.5M4.96 12.04L4.08 12.92M3.5 8.5L2.25 8.5M4.96 4.96L4.08 4.08M8.5 3.5L8.5 2.25M12.04 4.96L12.92 4.08" />
      <path d="M19 20.5h-7.5a3.25 3.25 0 01-.5-6.46 4.25 4.25 0 018.1.96A2.75 2.75 0 0119 20.5z" />
    </>
  ),
  cloud: <path d="M17 18.5H7.5a4 4 0 01-.6-7.96 5.5 5.5 0 0110.6 1.06A3.5 3.5 0 0117 18.5z" />,
  fog: (
    <>
      <path d="M17 15H7.5a4 4 0 01-.6-7.96 5.5 5.5 0 0110.6 1.06A3.5 3.5 0 0117 15z" />
      <path d="M5 18.5h9M8.5 21.5h10" />
    </>
  ),
  rain: (
    <>
      <path d="M17 15H7.5a4 4 0 01-.6-7.96 5.5 5.5 0 0110.6 1.06A3.5 3.5 0 0117 15z" />
      <path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3" />
    </>
  ),
  snow: (
    <>
      <path d="M17 15H7.5a4 4 0 01-.6-7.96 5.5 5.5 0 0110.6 1.06A3.5 3.5 0 0117 15z" />
      <path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01" />
    </>
  ),
  storm: (
    <>
      <path d="M17 15H7.5a4 4 0 01-.6-7.96 5.5 5.5 0 0110.6 1.06A3.5 3.5 0 0117 15z" />
      <path d="M13 15l-2.5 3.25h3.5L11.5 21.5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {ICONS[name]}
    </svg>
  );
}
