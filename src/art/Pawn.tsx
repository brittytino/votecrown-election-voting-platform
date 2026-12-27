import type { Pawn as P } from "@shared/types";
import { cn } from "@/lib/utils";

export const PAWN_PAINT: Record<P["color"], { base: string; dark: string; light: string }> = {
  marigold: { base: "#ffb31a", dark: "#d98a00", light: "#ffd87a" }, tomato: { base: "#f0563c", dark: "#b83721", light: "#ff9a86" }, leaf: { base: "#2fb36c", dark: "#1b8049", light: "#86dfae" },
  sky: { base: "#4ea9ee", dark: "#2679b8", light: "#a6d6fb" }, ink: { base: "#3d3a86", dark: "#24225a", light: "#7c79c9" }, rose: { base: "#ef7fae", dark: "#bd4d7e", light: "#ffbdd7" },
  teal: { base: "#1fb0aa", dark: "#107a76", light: "#82e0db" }, sand: { base: "#dcb783", dark: "#a98450", light: "#f3dcb8" },
};
const INK = "#17153b";

function Hat({ hat }: { hat: P["hat"] }) {
  const s = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: "round" as const };
  switch (hat) {
    case "cap": return <g {...s}><path d="M31 25a19 17 0 0 1 38 0z" fill="#f0563c" /><path d="M62 25h20c0-6-8-8-16-8" fill="#b83721" /></g>;
    case "party": return <g {...s}><path d="M50-8 66 21c-9 5-23 5-32 0z" fill="#ef7fae" /><path d="m41 9 15-4M37 17l25-6" stroke="#fff" /><circle cx="50" cy="-8" r="5" fill="#ffb31a" /></g>;
    case "beanie": return <g {...s}><path d="M31 23C31 4 69 4 69 23z" fill="#1fb0aa" /><rect x="28" y="19" width="44" height="9" rx="4.5" fill="#82e0db" /><circle cx="50" cy="6" r="5" fill="#fff" /></g>;
    case "grad": return <g {...s}><path d="M35 14v11c8 5 22 5 30 0V14z" fill="#24225a" /><path d="M50 0 84 12 50 24 16 12z" fill="#3d3a86" /><path d="M78 14v14" stroke="#ffb31a" strokeWidth="3" /><circle cx="78" cy="30" r="3.5" fill="#ffb31a" /></g>;
    case "headband": return <path d="M29 27c10-7 32-7 42 0v8c-10-7-32-7-42 0z" fill="#fff" {...s} />;
    case "hardhat": return <g {...s}><path d="M30 25C30 3 70 3 70 25z" fill="#ffb31a" /><path d="M45 8h10v17H45z" fill="#ffd87a" /><rect x="23" y="22" width="54" height="7" rx="3.5" fill="#ffb31a" /></g>;
    case "tophat": return <g {...s}><path d="M35-10h30l-2 31H37z" fill="#24225a" /><path d="M36.500 9h27v8h-26.500z" fill="#f0563c" /><rect x="24" y="19" width="52" height="7" rx="3.500" fill="#24225a" /></g>;
    case "crown": return <g {...s}><path d="M30 24 26 0l13 10L50-6l11 16L74 0l-4 24c-10 4-30 4-40 0z" fill="#ffb31a" /><circle cx="50" cy="15" r="3.500" fill="#f0563c" /></g>;
    default: return null;
  }
}
function FaceArt({ face }: { face: P["face"] }) {
  const l = { stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const, fill: "none" };
  const eyes = <><circle cx="42" cy="39" r="3.4" fill={INK} /><circle cx="58" cy="39" r="3.4" fill={INK} /></>;
  if (face === "grin") return <>{eyes}<path d="M41 46h18c-1 9-17 9-18 0z" fill="#fff" stroke={INK} strokeWidth="2.500" strokeLinejoin="round" /></>;
  if (face === "wink") return <><circle cx="42" cy="39" r="3.4" fill={INK} /><path d="M54 40c2-3 6-3 8 0M43 47c4 4 10 4 14 0" {...l} /></>;
  if (face === "calm") return <path d="M38 39c2 3 6 3 8 0M54 39c2 3 6 3 8 0M46 48h8" {...l} />;
  if (face === "wow") return <>{eyes}<ellipse cx="50" cy="49" rx="4" ry="5" fill={INK} /></>;
  return <>{eyes}<path d="M42 46c4 5 12 5 16 0" {...l} /></>;
}

/** A board-game pawn. Everyone in the app is one. */
export function Pawn({ pawn, className, title }: { pawn: P; className?: string; title?: string }) {
  const c = PAWN_PAINT[pawn.color];
  return (
    <svg viewBox="8 -16 84 134" className={cn("overflow-visible", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <ellipse cx="50" cy="108" rx="36" ry="9" fill={c.dark} stroke={INK} strokeWidth="3" />
      <path d="M41 58c-1 20-7 31-22 41 8 9 54 9 62 0-15-10-21-21-22-41z" fill={c.base} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M57 62c2 17 8 28 18 36-4 3-9 4-14 5-6-12-7-27-4-41z" fill={c.dark} opacity=".45" />
      <ellipse cx="50" cy="60" rx="17" ry="5.500" fill={c.light} stroke={INK} strokeWidth="3" />
      <circle cx="50" cy="38" r="22" fill={c.base} stroke={INK} strokeWidth="3" />
      <path d="M35 28c3-5 7-8 12-8" stroke={c.light} strokeWidth="5" strokeLinecap="round" fill="none" />
      <FaceArt face={pawn.face} />
      <Hat hat={pawn.hat} />
    </svg>
  );
}
