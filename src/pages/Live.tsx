import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Phase } from "@shared/types";
import { useApi, useAppState, type Face, type Results } from "@/lib/api";
import { PodiumScene } from "@/three/lazy";
import { Tally } from "@/art/Tally";
import { Avatar, Bar, Countdown, Loading, PhaseBadge, Problem } from "@/ui";
import { Brand } from "@/Shell";
import { ThemeButton } from "@/ui/ThemeButton";
import { Outcome, standings } from "./ResultsView";
import { Symbol } from "@/art/symbols";
import { cn, when } from "@/lib/utils";

interface Pub { id: string; title: string; description: string; phase: Phase; opens_at: string | null; closes_at: string | null; voted: number; eligible: number; positions: { id: string; title: string; candidates: Face[] }[]; results: Results | null }
/** Big-screen page for a projector or lobby TV. Cycles through positions once results are out. */
export default function Live() {
  const { id } = useParams();
  const { data: s } = useAppState();
  const { data: e, error } = useApi<Pub>(`/public/elections/${id}`, { every: 5000 });
  const [i, setI] = useState(0), [hold, setHold] = useState(false);
  const n = e?.results?.positions.length ?? 0;
  useEffect(() => { if (n < 2 || hold) return; const t = setInterval(() => setI((x) => x + 1), 12_000); return () => clearInterval(t); }, [n, hold]);
  if (error) return <Problem error={error} />;
  if (!e || !s) return <Loading />;
  const turnout = e.eligible ? (e.voted / e.eligible) * 100 : 0, p = e.results?.positions[i % n], live = e.phase === "voting";
  return (
    <main className="flex min-h-screen flex-col px-5 py-5 sm:px-10">
      <div className="flex items-center justify-between gap-4"><Brand name={s.org.name} logo={s.org.logo} /><span className="flex items-center gap-2"><PhaseBadge phase={e.phase} /><ThemeButton /></span></div>
      <h1 className="mt-4 text-center text-4xl sm:text-6xl">{e.title}</h1>
      {p ? <div className="flex flex-1 flex-col"><p className="mt-3 text-center font-display text-2xl font-semibold text-soft sm:text-3xl">{p.title}</p><p className="text-center font-display text-3xl font-bold sm:text-5xl"><Outcome p={p} live={live} /></p><PodiumScene key={p.id} standings={standings(p)} celebrate={!live && p.result.winners.length > 0} className="min-h-[380px] flex-1" />{n > 1 && <div className="flex flex-wrap justify-center gap-2">{e.results!.positions.map((x, k) => <button key={x.id} onClick={() => { setI(k); setHold(true); }} aria-pressed={k === i % n} className={cn("rounded-xl px-4 py-1.5 font-display font-semibold", k === i % n ? "bg-marigold text-[#17153b]" : "text-soft hover:bg-panel")}>{x.title}</button>)}</div>}</div>
        : <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 py-6 lg:grid-cols-[1fr_1.3fr]">
          <div className="text-center"><Tally mood={live ? "wave" : e.phase === "closed" ? "guard" : "happy"} className="mx-auto h-52 sm:h-72" />{live || e.phase === "closed" ? <><p className="tnum mt-3 font-display text-7xl font-bold leading-none">{Math.round(turnout)}%</p><p className="mb-3 text-xl text-soft">{e.voted} of {e.eligible} have voted</p><Bar value={turnout} tone="bg-marigold" className="h-6" label="Turnout" /></> : null}<p className="mt-4 font-display text-2xl font-semibold">{live ? e.closes_at ? <>Closes in <Countdown to={e.closes_at} /></> : "Voting is open" : e.phase === "closed" ? "The box is sealed. Counting is under way." : e.opens_at ? `Voting opens ${when(e.opens_at)}` : "Voting opens soon"}</p></div>
          <div className="space-y-6">{e.positions.map((x) => <section key={x.id}><h2 className="mb-2 text-2xl">{x.title}</h2><ul className="flex flex-wrap gap-3">{x.candidates.map((c) => <li key={c.id} className="tile flex items-center gap-3 p-2.5 pr-4"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-14 w-14" /><span className="font-display text-lg font-bold">{c.name}</span><Symbol id={c.symbol} className="text-soft" /></li>)}{!x.candidates.length && <li className="text-soft">No candidates yet</li>}</ul></section>)}</div></div>}
    </main>
  );
}
