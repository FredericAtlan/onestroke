// Original line icons, drawn for this app.
const PATHS = {
  home: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z",
  stories: "M5 5h14M5 12h14M5 19h9",
  proofs: "M7 3h7l4 4v14H7zM14 3v4h4M9.5 14.5l2 2 4-4.5",
  build: "M12 5v14M5 12h14",
  play: "M8 5.5v13l11-6.5z",
  next: "M7 6l8 6-8 6M18 6v12",
  restart: "M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4",
  chevron: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6 6l12 12M18 6 6 18",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  link: "M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5",
  download: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
  shield: "M12 3l7 3v5c0 5-3 8.500-7 10-4-1.500-7-5-7-10V6z",
  clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2",
  bolt: "M13 3 5 13.500h6L10 21l8-10.500h-6z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset=".62" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#f08a4b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#logo)" />
      <path d="M22.5 31.5 L30.5 39.5 L45.5 21.5 C52 30 50.5 43 39.5 48.5 C28 54 15.5 46.5 14 34.5 C12.5 22 22.5 12.5 35 14" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
