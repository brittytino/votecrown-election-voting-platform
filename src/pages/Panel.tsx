import { Check, Star } from "lucide-react";
import { useState } from "react";
import type { Criterion, PositionConfig, Method } from "@shared/types";
import { useAct, useApi, type Face } from "@/lib/api";
import { Area, Avatar, Bar, Button, Card, Empty, Header, Loading, Modal, Problem } from "@/ui";
import { cn } from "@/lib/utils";

type C = Face & { manifesto: string; evaluation: { scores: Record<string, number>; remarks: string } | null };
interface P { id: string; title: string; criteria: Criterion[]; positions: { id: string; title: string; method: Method; config: PositionConfig; candidates: C[] }[] }
export default function Panel() {
  const { data, error } = useApi<P[]>("/panel");
  const [open, setOpen] = useState<{ c: C; criteria: Criterion[] } | null>(null);
  if (error) return <Problem error={error} />;
  if (!data) return <Loading />;
  return <><Header title="Interview panel" sub="Score each candidate after you've spoken to them. You can change your scores until voting closes." />
    {!data.length && <Card><Empty title="No interviews right now"><p>Candidates appear here when an election with a panel is running.</p></Empty></Card>}
    {data.map((e) => { const all = e.positions.flatMap((p) => p.candidates), done = all.filter((c) => c.evaluation).length; return <section key={e.id} className="mb-9"><div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2"><h2 className="text-3xl">{e.title}</h2><div className="flex min-w-[220px] flex-1 items-center gap-3"><Bar className="flex-1" tone="bg-marigold" value={all.length ? (done / all.length) * 100 : 0} label="Candidates scored" /><span className="tnum font-semibold">{done} of {all.length}</span></div></div>
      {e.positions.filter((p) => p.candidates.length).map((p) => <div key={p.id} className="mb-5"><h3 className="mb-2 text-xl">{p.title}{p.config.panelWeight ? <span className="ml-2 font-sans text-base font-normal text-soft">Panel counts for {p.config.panelWeight}%</span> : null}</h3><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{p.candidates.map((c) => { const v = c.evaluation && Object.values(c.evaluation.scores), avg = v ? v.reduce((a, b) => a + b, 0) / v.length : null; return <button key={c.id} onClick={() => setOpen({ c, criteria: e.criteria })} className="key !flex !justify-start gap-4 border-2 border-line bg-panel p-4 text-left"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-16 w-16" /><span className="min-w-0"><span className="block text-xl leading-tight">{c.name}</span><span className={cn("flex items-center gap-1 font-sans text-base font-semibold", avg ? "text-leaf" : "text-soft")}>{avg ? <><Check size={17} strokeWidth={3} />You gave {avg.toFixed(1)}</> : "Not scored yet"}</span></span></button>; })}</div></div>)}</section>; })}
    <Modal wide open={!!open} onClose={() => setOpen(null)} title={`Score ${open?.c.name ?? ""}`}>{open && <Card5 c={open.c} criteria={open.criteria} onDone={() => setOpen(null)} />}</Modal></>;
}
function Card5({ c, criteria, onDone }: { c: C; criteria: Criterion[]; onDone: () => void }) {
  const [scores, setScores] = useState<Record<string, number>>(c.evaluation?.scores ?? {}), [remarks, setRemarks] = useState(c.evaluation?.remarks ?? "");
  const { act, busy } = useAct();
  const left = criteria.filter((k) => !scores[k.id]).length;
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await act("PUT", `/candidates/${c.id}/evaluation`, { scores: Object.fromEntries(criteria.map((k) => [k.id, scores[k.id]])), remarks }, "Scores saved")) onDone(); }}>
      {c.manifesto && <details className="mb-4 rounded-2xl bg-well px-4 py-3"><summary className="cursor-pointer font-semibold">{c.tagline || "Their pitch"}</summary><p className="mt-2 whitespace-pre-line">{c.manifesto}</p></details>}
      <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{criteria.map((k) => <div key={k.id} role="radiogroup" aria-label={k.label} className="flex items-center justify-between gap-3"><span className="leading-tight">{k.label}</span><span className="flex shrink-0">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={scores[k.id] === n} aria-label={`${n} out of 5`} onClick={() => setScores({ ...scores, [k.id]: n })} className="p-0.5"><Star size={27} className={cn(n <= (scores[k.id] ?? 0) ? "fill-marigold text-marigold-deep" : "text-soft/50")} /></button>)}</span></div>)}</div>
      <div className="mt-5"><Area label="Notes" maxLength={1000} rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} hint="Election officers can read these. Candidates can't." /></div>
      <Button type="submit" size="lg" className="mt-5 w-full" disabled={busy || left > 0}>{left ? `${left} left to score` : "Save scores"}</Button>
    </form>
  );
}
