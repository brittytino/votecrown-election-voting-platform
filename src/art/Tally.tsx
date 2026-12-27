import { cn } from "@/lib/utils";
const INK = "#17153b";
type Mood = "happy" | "wave" | "think" | "sleep" | "cheer" | "guard";

/** Tally, the ballot box who runs the place. */
export function Tally({ mood = "happy", className }: { mood?: Mood; className?: string }) {
  const s = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const up = "M168 118c18-6 24-24 26-42", down = "M168 122c14 4 20 14 18 28";
  const lup = "M32 118C14 112 8 94 6 76", ldown = "M32 122c-14 4-20 14-18 28";
  const limb = { ...s, stroke: "var(--limb)" };
  return (
    <svg viewBox="-6 0 212 214" className={cn("overflow-visible", className)} aria-hidden>
      <ellipse cx="100" cy="206" rx="68" ry="7" fill={INK} opacity=".12" />
      <path d="M74 178v22h-16M126 178v22h16" fill="none" {...limb} strokeWidth={9} />
      <path d={mood === "cheer" ? lup : ldown} fill="none" {...limb} strokeWidth={9} />
      <path d={mood === "cheer" || mood === "wave" ? up : down} fill="none" {...limb} strokeWidth={9} />
      {(mood === "cheer" || mood === "wave") && <circle cx="195" cy="72" r="9" fill="#ffd87a" {...s} />}
      {mood === "cheer" && <circle cx="5" cy="72" r="9" fill="#ffd87a" {...s} />}
      <g className={mood === "sleep" ? "" : "origin-bottom animate-bob"}>
        <path d="M66 12h68v56H66z" fill="#fff" {...s} transform="rotate(-5 100 40)" />
        <path d="m82 34 9 10 20-22" fill="none" stroke="#2438c9" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" transform="rotate(-5 100 40)" />
      </g>
      <path d="M44 56h112l14 18H30z" fill="#ffd87a" {...s} />
      <path d="M62 65h76" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <rect x="30" y="74" width="140" height="108" rx="20" fill="#ffb31a" {...s} />
      <path d="M148 78c10 3 18 10 18 18v66c0 9-8 16-20 16 5-30 6-66 2-100z" fill="#d98a00" opacity=".45" />
      {mood === "sleep" ? <path d="M64 118c4 5 14 5 18 0M118 118c4 5 14 5 18 0" fill="none" {...s} strokeWidth={5} />
        : <><ellipse cx="73" cy="114" rx="8" ry={mood === "cheer" ? 10 : 9} fill={INK} /><ellipse cx="127" cy="114" rx="8" ry={mood === "cheer" ? 10 : 9} fill={INK} /><circle cx="76" cy="110" r="3" fill="#fff" /><circle cx="130" cy="110" r="3" fill="#fff" /></>}
      {mood === "think" && <path d="M60 98c6-5 14-5 20-1M116 92c8-2 16 0 20 6" fill="none" {...s} strokeWidth={5} />}
      {mood === "cheer" ? <path d="M78 134h44c-2 24-42 24-44 0z" fill="#b83721" {...s} />
        : mood === "think" ? <path d="M88 144h22" {...s} strokeWidth={5} />
        : mood === "guard" ? <g><circle cx="100" cy="146" r="16" fill="#fff" {...s} /><path d="M100 140v7M100 147l5 5" fill="none" {...s} /></g>
        : <path d="M80 136c10 13 30 13 40 0" fill="none" {...s} strokeWidth={5} />}
      <circle cx="54" cy="132" r="7" fill="#f0563c" opacity=".5" /><circle cx="146" cy="132" r="7" fill="#f0563c" opacity=".5" />
      {mood === "sleep" && <g fill="none" {...limb}><path d="M172 48h14l-14 16h14M190 22h10l-10 12h10" /></g>}
    </svg>
  );
}
