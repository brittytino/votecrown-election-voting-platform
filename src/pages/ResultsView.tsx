import { Trophy } from "lucide-react";
import { useState } from "react";
import { METHOD_INFO } from "@shared/types";
import { useApi, type Results } from "@/lib/api";
import { PodiumScene, type Standing } from "@/three/lazy";
import { Avatar, Card, Loading, Problem, Tabs } from "@/ui";
import { cn, num, pct, plural } from "@/lib/utils";

type Pos = Results["positions"][number];
/** One measure per method, so the podium, bars and numbers always agree. */
export const measure = (p: Pos, id: string) => {
  const r = p.result.rows.find((x) => x.id === id)!;
  const blended = !!p.config.panelWeight || p.method === "panel";
  const value = blended ? r.score : r.share;
  const label = blended ? `${num(Math.round(r.score * 10) / 10)} / 100` : p.method === "score" ? `${((r.share / 100) * (p.config.scoreMax ?? 5)).toFixed(2)} avg` : p.method === "borda" || p.method === "points" ? plural(r.votes, "point") : p.method === "yesno" ? `${pct(r.share)} yes` : p.method === "ranked" ? pct(r.share) : plural(r.votes, "vote");
  return { r, value, label, blended };
};
export const standings = (p: Pos): Standing[] => {
  const max = Math.max(1, ...p.result.rows.map((r) => measure(p, r.id).value));
  return p.result.rows.map((r) => { const c = p.candidates.find((x) => x.id === r.id)!, m = measure(p, r.id); return { id: r.id, name: c.name, pawn: c.pawn, label: m.label, height: 0.25 + (m.value / max) * 2.1, winner: p.result.winners.includes(r.id) }; });
};

export function ResultsPanel({ id, live }: { id: string; live?: boolean }) {
  const { data, error, refetch } = useApi<Results>(`/elections/${id}/results`, { every: live ? 5000 : undefined });
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Loading />;
  return <ResultsView data={data} live={live} />;
}

export function ResultsView({ data, live }: { data: Results; live?: boolean }) {
  const [at, setAt] = useState(data.positions[0]?.id);
  const p = data.positions.find((x) => x.id === at) ?? data.positions[0];
  if (!p) return null;
  return (
    <div className="space-y-5">
      {data.sealOk === false && <div role="alert" className="rounded-2xl bg-[#ce3620] px-5 py-4 text-white"><strong className="font-display text-xl">The ballot box doesn't match its seal.</strong><p>Ballots changed after voting closed. Don't rely on this result until someone has investigated.</p></div>}
      <div className="flex flex-wrap gap-x-10 gap-y-3">{[[plural(data.ballots, "ballot"), `from ${data.eligible} eligible`], [pct(data.turnout), "turnout"], ...(data.quorum ? [[data.quorumMet ? "Quorum met" : "Below quorum", `${data.quorum}% needed`]] : [])].map(([a, b]) => <div key={b}><div className={cn("font-display text-3xl font-bold leading-none", a === "Below quorum" && "text-tomato")}>{a}</div><div className="text-soft">{b}</div></div>)}</div>
      {data.positions.length > 1 && <Tabs value={p.id} onChange={setAt} tabs={data.positions.map((x) => ({ id: x.id, label: x.title }))} />}
      <PositionResult key={p.id} p={p} live={live} />
      {data.seal && <p className="break-all text-[15px] text-soft">Ballot box seal: <span className="font-mono text-sm">{data.seal.root}</span></p>}
    </div>
  );
}

export function Outcome({ p, live }: { p: Pos; live?: boolean }) {
  const { result: r } = p, name = (id: string) => p.candidates.find((c) => c.id === id)?.name ?? "";
  const list = (ids: string[]) => new Intl.ListFormat("en").format(ids.map(name));
  if (!r.valid && p.method !== "panel") return <>No votes yet</>;
  if (r.notaWon) return <>None of the above came first, so nobody is elected</>;
  if (r.tie) return <>{r.winners.length > 0 && `${list(r.winners)} elected. `}Tie between {list(r.tie.ids)}{r.tie.seats > 1 && ` for ${r.tie.seats} seats`}</>;
  if (!r.winners.length) return <>Nobody is elected</>;
  return <>{list(r.winners)} {live ? (r.winners.length > 1 ? "are ahead" : "is ahead") : r.winners.length > 1 ? "are elected" : "is elected"}</>;
}

function PositionResult({ p, live }: { p: Pos; live?: boolean }) {
  const { result: r } = p;
  const rows = [...r.rows.map((x) => ({ key: x.id, c: p.candidates.find((c) => c.id === x.id)!, ...measure(p, x.id) }))];
  const win = (id: string) => r.winners.includes(id);
  return (
    <>
      <div className="overflow-hidden rounded-[28px] bg-[#cfe7f8] dark:bg-[#26245c]"><h2 className="px-6 pt-6 text-center text-3xl sm:text-4xl"><Outcome p={p} live={live} /></h2><PodiumScene standings={standings(p)} celebrate={!live && r.winners.length > 0} className="h-[340px] sm:h-[440px]" /></div>
      <Card>
        <h3 className="mb-4 text-xl">{METHOD_INFO[p.method].label}{p.seats > 1 && `, ${p.seats} seats`}</h3>
        <ul className="space-y-4">{rows.map(({ key, c, r: x, value, label, blended }) => (
          <li key={key} className="flex items-center gap-4"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} /><div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-3"><span className="flex items-center gap-2 font-display text-lg font-bold leading-tight">{c.name}{win(key) && <Trophy size={18} aria-label={live ? "Ahead" : "Elected"} className="shrink-0 fill-marigold text-marigold-deep" />}</span><span className="tnum shrink-0 font-semibold">{label}</span></div>
            <div className="mt-1 h-3.5 rounded-r-[4px] bg-well" title={`${c.name}: ${label}, ${pct(value)}`}><div className="h-full rounded-r-[4px] bg-blue" style={{ width: `${value}%` }} /></div>
            {blended && p.method !== "panel" && <p className="mt-1 text-[15px] text-soft">Votes {pct(x.share)}, interview panel {x.panel === null ? "not scored" : pct(x.panel)}</p>}{p.method === "yesno" && <p className="mt-1 text-[15px] text-soft">{x.votes} yes, {x.no} no</p>}{p.method === "ranked" && <p className="mt-1 text-[15px] text-soft">{plural(x.votes, "first choice", "first choices")}</p>}</div></li>
        ))}</ul>
        <p className="mt-5 text-soft">{[r.notaVotes !== null && `None of the above: ${r.notaVotes}`, p.method !== "panel" && `Left blank: ${r.abstained}`, r.quota !== undefined && `Votes needed to win a seat: ${r.quota}`].filter(Boolean).join(". ")}</p>
      </Card>
      {p.method === "ranked" && !!r.rounds?.length && <Rounds p={p} />}
    </>
  );
}
function Rounds({ p }: { p: Pos }) {
  const rounds = p.result.rounds!;
  return (
    <Card><h3 className="mb-3 text-xl">Round by round</h3><div className="overflow-x-auto"><table className="tnum w-full min-w-[420px] text-left"><thead><tr className="border-b-2 border-line text-soft"><th className="py-2 pr-4 font-semibold">Candidate</th>{rounds.map((_, i) => <th key={i} className="px-3 py-2 text-right font-semibold">Round {i + 1}</th>)}</tr></thead>
      <tbody>{p.result.rows.map((row) => <tr key={row.id} className="border-b border-line"><th className="py-2 pr-4 font-semibold">{p.candidates.find((c) => c.id === row.id)?.name}</th>{rounds.map((r, i) => { const v = r.counts[row.id]; return <td key={i} className={cn("px-3 py-2 text-right", r.eliminated.includes(row.id) && "text-tomato", r.elected.includes(row.id) && "font-bold text-leaf")}>{v === undefined ? "" : num(Math.round(v * 100) / 100)}{r.eliminated.includes(row.id) && <span className="block text-sm">out</span>}{r.elected.includes(row.id) && <span className="block text-sm">elected</span>}</td>; })}</tr>)}
        <tr className="text-soft"><th className="py-2 pr-4 font-normal">No choices left</th>{rounds.map((r, i) => <td key={i} className="px-3 py-2 text-right">{num(Math.round(r.exhausted * 100) / 100)}</td>)}</tr></tbody></table></div>
      {rounds.filter((r) => r.note).map((r, i) => <p key={i} className="mt-2 text-soft">{r.note}</p>)}</Card>
  );
}
