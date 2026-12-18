// Characters drawn for this app: faces for people, emblems for businesses.
import type { ReactNode } from "react";

const BACK: Record<string, [string, string]> = {
  owner: ["#7c6cff", "#4b39d6"], artisan: ["#ffb547", "#f0761a"], foreman: ["#35c7c0", "#0d8a93"],
  supplier: ["#8fd46a", "#3f9b45"], financier: ["#ff8fb1", "#d8457a"], manager: ["#9aa6c4", "#5a678c"],
  stranger: ["#4a4d62", "#1d1f2e"], solver: ["#5fd0ff", "#2673e8"], timer: ["#b8a6ff", "#6e59d9"],
  joinery: ["#e9a86b", "#b4642c"], trader: ["#c8a165", "#8a6730"], haulier: ["#6ea8ff", "#3454d1"],
  workshop: ["#ff8a65", "#d2452b"], wholesaler: ["#66d1a3", "#1f8f68"], sawmill: ["#a7c957", "#5f8a26"],
  business: ["#8c9eff", "#4655c9"],
};

const face = (skin: string, shirt: string, extra: ReactNode) => (
  <>
    <path d="M12 64c1-13 9-19 20-19s19 6 20 19z" fill={shirt} />
    <path d="M27 38h10v9q-5 4-10 0z" fill={skin} />
    <circle cx="32" cy="29" r="12.500" fill={skin} />
    <circle cx="27.500" cy="30" r="1.700" fill="#2a2140" />
    <circle cx="36.500" cy="30" r="1.700" fill="#2a2140" />
    <path d="M28 35.500q4 3 8 0" fill="none" stroke="#2a2140" strokeWidth="1.700" strokeLinecap="round" />
    {extra}
  </>
);

const hardHat = (color: string) => (
  <>
    <path d="M18 24a14 13 0 0 1 28 0z" fill={color} />
    <rect x="15" y="22.500" width="34" height="4.500" rx="2.200" fill={color} />
    <rect x="29" y="10" width="6" height="12" rx="2.500" fill="#fff" opacity=".45" />
  </>
);

const W = { fill: "none", stroke: "#fff", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ART: Record<string, ReactNode> = {
  owner: face("#f4c39c", "#fff", <>
    <path d="M19.500 29q-1-15 13-14.500T45 29q-4-1-7-8-6 7-18.500 8z" fill="#4a2f23" />
    <path d="M27 55l5-4.500 5 4.500v6H27z" fill="#4b39d6" />
  </>),
  artisan: face("#c98a5e", "#2f3a56", <>{hardHat("#ffd83d")}<path d="M22 49v15M42 49v15" stroke="#ff9f1c" strokeWidth="5" /></>),
  foreman: face("#e8ac83", "#ff8a3d", <>{hardHat("#f7f8fc")}<rect x="38" y="47" width="13" height="16" rx="2" fill="#fff" /><path d="M41 53h7M41 57h7" stroke="#0d8a93" strokeWidth="1.600" /></>),
  supplier: face("#f1b98f", "#2e5e3a", <>
    <path d="M19 25q1-11 13-11t13 11z" fill="#2e5e3a" /><rect x="35" y="22" width="15" height="4" rx="2" fill="#2e5e3a" />
    <rect x="23" y="50" width="18" height="12" rx="2" fill="#d9a15b" /><path d="M32 50v12" stroke="#8a5a2b" strokeWidth="2" />
  </>),
  financier: face("#f6cba8", "#3b2140", <>
    <path d="M19 33q-4-20 13-19t13 19q-3-2-4-12-10 6-18 3-1 6-4 9z" fill="#2c1b17" />
    <circle cx="45" cy="52" r="8" fill="#ffd25e" stroke="#c99512" strokeWidth="2" />
  </>),
  manager: face("#b97c58", "#eef0f8", <>
    <path d="M20 27q0-13 12-13t12 13q-12-7-24 0z" fill="#1d1a22" />
    <rect x="37" y="50" width="11" height="8" rx="2" fill="#5a678c" />
  </>),
  stranger: <>
    <path d="M11 64c1-14 9-19 21-19s20 5 21 19z" fill="#0e0f18" />
    <path d="M17 34q0-21 15-21t15 21q0 13-15 13T17 34z" fill="#10111c" />
    <ellipse cx="32" cy="31" rx="10" ry="11" fill="#d5a184" />
    <path d="M22 28h20v6q-10 4-20 0z" fill="#10111c" />
    <circle cx="27.500" cy="31" r="1.700" fill="#fff" /><circle cx="36.500" cy="31" r="1.700" fill="#fff" />
  </>,
  solver: <>
    <path d="M20 22l24 6-9 17z" {...W} opacity=".8" />
    <circle cx="20" cy="22" r="6" fill="#fff" /><circle cx="44" cy="28" r="5" fill="#fff" /><circle cx="35" cy="45" r="7" fill="#ffd25e" />
  </>,
  timer: <>
    <circle cx="32" cy="34" r="17" fill="#fff" />
    <path d="M32 24v10l7 5" fill="none" stroke="#4b39d6" strokeWidth="3.500" strokeLinecap="round" />
    <path d="M27 11h10M32 11v6" {...W} />
  </>,
  joinery: <><path d="M15 40l26-22 8 9-26 22z" fill="#fff" /><path d="M23 49l4-6 3 4 4-6 3 4 4-6 3 4 5-10" {...W} strokeWidth={2.500} /></>,
  trader: <><rect x="14" y="21" width="36" height="7" rx="2" fill="#fff" /><rect x="18" y="31" width="32" height="7" rx="2" fill="#fff" opacity=".85" /><rect x="14" y="41" width="36" height="7" rx="2" fill="#fff" /></>,
  haulier: <><path d="M12 22h25v21H12zM37 29h9l7 8v6H37z" fill="#fff" /><circle cx="21" cy="45" r="5" fill="#1d2b6b" stroke="#fff" strokeWidth="2.500" /><circle cx="44" cy="45" r="5" fill="#1d2b6b" stroke="#fff" strokeWidth="2.500" /></>,
  workshop: <><circle cx="32" cy="32" r="10" {...W} strokeWidth={5} /><path d="M32 13v7M32 44v7M13 32h7M44 32h7M19 19l5 5M40 40l5 5M45 19l-5 5M24 40l-5 5" {...W} strokeWidth={4} /></>,
  wholesaler: <><path d="M13 35h18v15H13zM33 35h18v15H33zM23 18h18v15H23z" fill="#fff" /><path d="M22 35v6M42 35v6M32 18v6" stroke="#1f8f68" strokeWidth="3" /></>,
  sawmill: <><circle cx="32" cy="32" r="18" fill="#fff" /><circle cx="32" cy="32" r="11" fill="none" stroke="#5f8a26" strokeWidth="2.500" /><circle cx="32" cy="32" r="5" fill="none" stroke="#5f8a26" strokeWidth="2.500" /></>,
  business: <><path d="M14 28l4-12h28l4 12q-4 6-9 0-4 6-9 0-5 6-9 0-5 6-9 0z" fill="#fff" /><path d="M18 34v15h28V34" {...W} /><rect x="28" y="38" width="8" height="11" fill="#fff" /></>,
};

export function Avatar({ look, size = 56 }: { look: string; size?: number }) {
  const [a, b] = BACK[look] ?? BACK.business!;
  const id = `av-${look}`;
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <clipPath id={`${id}-c`}><circle cx="32" cy="32" r="32" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-c)`}>
        <rect width="64" height="64" fill={`url(#${id})`} />
        {ART[look] ?? ART.business}
      </g>
    </svg>
  );
}
