import { useState } from "react";
import { ORG_KINDS, PAWN_COLORS, PAWN_FACES, PAWN_HATS, ROLE_INFO, type PawnHat } from "@shared/types";
import { useAct, useAppState } from "@/lib/api";
import { PAWN_PAINT, Pawn } from "@/art/Pawn";
import { PawnScene } from "@/three/lazy";
import { Button, Card, Header, LinkButton } from "@/ui";
import { cn } from "@/lib/utils";

const BADGE_COLORS = ["#ffb31a", "#f0563c", "#2fb36c", "#4ea9ee", "#ef7fae", "#1fb0aa", "#7c79c9", "#dcb783"];
export default function Profile() {
  const { data } = useAppState();
  const me = data!.user!, org = data!.org, k = ORG_KINDS[org.kind];
  const [pawn, setPawn] = useState(me.pawn);
  const { act, busy } = useAct();
  const changed = JSON.stringify(pawn) !== JSON.stringify(me.pawn);
  const opt = (on: boolean) => cn("relative flex h-16 w-16 items-end justify-center overflow-hidden rounded-2xl border-[3px] bg-well", on ? "border-blue" : "border-transparent hover:border-line");
  return (
    <>
      <Header title={me.name} sub={org.gamification ? `Level ${me.level}, ${me.xp} XP. ${me.to - me.xp} to go until level ${me.level + 1}.` : ROLE_INFO[me.role].label} />
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <div className="flex flex-col overflow-hidden rounded-[28px] bg-[#cfe7f8] p-4 text-center dark:bg-[#26245c]"><PawnScene pawn={pawn} className="h-[400px] shrink-0 lg:flex-1" /><Button className="w-full" disabled={!changed || busy} onClick={() => act("PATCH", "/me", { pawn }, "Looking good")}>{changed ? "Save this look" : "This is you"}</Button></div>
        <Card className="space-y-5"><h2 className="text-2xl">Style your pawn</h2>
          <div><h3 className="mb-2 text-lg">Colour</h3><div className="flex flex-wrap gap-2.5">{PAWN_COLORS.map((c) => <button key={c} aria-label={c} aria-pressed={pawn.color === c} onClick={() => setPawn({ ...pawn, color: c })} className={cn("h-12 w-12 rounded-2xl border-4", pawn.color === c ? "border-ink" : "border-transparent")} style={{ background: PAWN_PAINT[c].base }} />)}</div></div>
          <div><h3 className="mb-2 text-lg">Face</h3><div className="flex flex-wrap gap-2.5">{PAWN_FACES.map((f) => <button key={f} aria-label={f} aria-pressed={pawn.face === f} onClick={() => setPawn({ ...pawn, face: f })} className={opt(pawn.face === f)}><Pawn pawn={{ ...pawn, face: f, hat: "none" }} className="h-20 translate-y-5" /></button>)}</div></div>
          <div><h3 className="mb-2 text-lg">Hat</h3><div className="flex flex-wrap gap-2.5">{(Object.keys(PAWN_HATS) as PawnHat[]).map((h) => { const locked = org.gamification && PAWN_HATS[h] > me.level; return <button key={h} disabled={locked} aria-label={locked ? `${h}, unlocks at level ${PAWN_HATS[h]}` : h} aria-pressed={pawn.hat === h} onClick={() => setPawn({ ...pawn, hat: h })} className={cn(opt(pawn.hat === h), "h-[74px]")}><Pawn pawn={{ ...pawn, hat: h }} className={cn("h-[72px] translate-y-4", locked && "opacity-25")} />{locked && <span className="absolute inset-x-0 bottom-0 bg-[#17153b] font-display text-[13px] font-bold leading-snug text-white">Level {PAWN_HATS[h]}</span>}</button>; })}</div></div>
        </Card>
        {org.gamification && <Card className="lg:col-span-2"><h2 className="mb-4 text-2xl">Badges</h2><ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">{me.badges.map((b, i) => { const on = b.have >= b.count; return <li key={b.id} className={cn("text-center", !on && "opacity-55")}><svg viewBox="0 0 80 84" className="mx-auto h-20" aria-hidden><path d="M22 48 14 82l14-7 9 9 5-34M58 48l8 34-14-7-9 9-5-34" fill={on ? BADGE_COLORS[i] : "rgb(var(--line))"} opacity=".65" /><circle cx="40" cy="32" r="29" fill={on ? BADGE_COLORS[i] : "rgb(var(--line))"} stroke={on ? "#17153b" : "none"} strokeWidth="3" /><circle cx="40" cy="32" r="20" fill="#fff" opacity=".35" />{on && <path d="m29 33 8 8 15-18" fill="none" stroke="#17153b" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}{!on && <text x="40" y="39" textAnchor="middle" className="fill-current font-display text-[19px] font-bold">{b.have}/{b.count}</text>}</svg><h3 className="mt-1 text-lg leading-tight">{b.name}</h3><p className="text-[15px] leading-tight text-soft">{b.how}</p></li>; })}</ul></Card>}
        <Card className="lg:col-span-2"><h2 className="mb-3 text-2xl">Your details</h2><dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">{[["Role", ROLE_INFO[me.role].label], ["Email", me.email], [k.idLabel, me.identifier], [k.group, me.department], ...Object.entries(me.attributes)].filter(([, v]) => v).map(([a, b]) => <div key={a}><dt className="text-[15px] capitalize text-soft">{a}</dt><dd className="break-words font-semibold">{b}</dd></div>)}</dl><p className="mb-4 mt-4 text-soft">Something wrong? Ask an admin to correct it.</p>{me.via !== "code" && <LinkButton to="/new-password" tone="plain" size="sm">Change password</LinkButton>}</Card>
      </div>
    </>
  );
}
