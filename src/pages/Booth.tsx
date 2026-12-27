import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Minus, Plus, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NOTA, type Choice, type Method, type PositionConfig } from "@shared/types";
import { api, queryClient, useApi, type Face } from "@/lib/api";
import { CastScene } from "@/three/lazy";
import { Symbol } from "@/art/symbols";
import { Avatar, Button, Loading, Modal, Problem } from "@/ui";
import { cn, download, plural } from "@/lib/utils";
import { toast } from "sonner";

type C = Face & { manifesto: string };
interface BallotPosition { id: string; title: string; description: string; seats: number; method: Method; config: PositionConfig; candidates: C[] }
interface Ballot { id: string; title: string; closes_at: string | null; positions: BallotPosition[] }
type Picks = Record<string, Choice | null>;
export interface Receipt { receipt: string; fingerprint: string; xp: number; title: string }

const howTo = (p: BallotPosition) => {
  const max = p.config.maxChoices ?? p.seats;
  switch (p.method) {
    case "plurality": return max > 1 ? `Pick up to ${max}.` : "Pick one.";
    case "approval": return "Pick everyone you'd be happy with.";
    case "ranked": case "borda": return "Tap in order of preference, favourite first. Rank as many as you like.";
    case "score": return `Rate each person from 0 to ${p.config.scoreMax ?? 5}.`;
    case "points": return `Share out ${p.config.budget ?? 10} points however you like.`;
    case "yesno": return "Say yes or no to each person.";
    default: return "";
  }
};
const empty = (c: Choice | null | undefined) => !c || Object.values(c).every((v) => (Array.isArray(v) ? !v.length : !Object.keys(v).length));

/** The voting booth. Used by the app and by kiosk mode. Nothing is sent or saved until "Cast my ballot". */
export function Booth({ id, onDone, onLeave }: { id: string; onDone: (r: Receipt) => void; onLeave: () => void }) {
  const { data, error } = useApi<Ballot>(`/elections/${id}/ballot`);
  // Keep the first copy. The server reshuffles on every request, and names must not move mid-vote.
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [step, setStep] = useState(0), [picks, setPicks] = useState<Picks>({}), [busy, setBusy] = useState(false), [reading, setReading] = useState<C | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (data && !ballot) setBallot(data); }, [data, ballot]);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [step]);
  if (!ballot) return error ? <Problem error={error} /> : <Loading />;
  const p = ballot.positions[step], n = ballot.positions.length;
  const cast = async () => {
    setBusy(true);
    try { const r = await api("POST", `/elections/${id}/ballot`, { choices: picks }); onDone({ ...r, title: ballot.title }); void queryClient.invalidateQueries({ predicate: (q) => !String(q.queryKey[0]).endsWith("/ballot") }); }
    catch (e) { toast.error((e as Error).message); setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-3xl px-4 pb-32 pt-5">
      <div className="mb-6 flex items-center gap-4"><button onClick={onLeave} aria-label="Leave without voting" className="rounded-xl p-2 text-soft hover:bg-panel hover:text-ink"><X /></button><div className="flex flex-1 gap-1.5" aria-label={`Step ${step + 1} of ${n + 1}`}>{Array.from({ length: n + 1 }, (_, i) => <span key={i} className={cn("h-3.5 flex-1 rounded-md transition-colors", i <= step ? "bg-marigold" : "bg-panel ring-2 ring-inset ring-line")} />)}</div></div>
      {p ? <>
        <h1 ref={top} tabIndex={-1} className="text-4xl outline-none">{p.title}</h1><p className="mb-6 mt-1 text-lg text-soft">{howTo(p)} {p.description}</p>
        <Chooser key={p.id} p={p} value={picks[p.id] ?? null} onChange={(c) => setPicks((x) => ({ ...x, [p.id]: c }))} onRead={setReading} />
      </> : <>
        <h1 ref={top} tabIndex={-1} className="text-4xl outline-none">Check your ballot</h1><p className="mb-6 mt-1 text-lg text-soft">You can't change it once it's in the box.</p>
        <ul className="tile divide-y-2 divide-line">{ballot.positions.map((x, i) => <li key={x.id} className="flex items-start justify-between gap-4 px-5 py-4"><div><h2 className="text-lg text-soft">{x.title}</h2><Summary p={x} c={picks[x.id]} /></div><button className="font-semibold text-blue-text underline" onClick={() => setStep(i)}>Change</button></li>)}</ul>
      </>}
      <div className="fixed inset-x-0 bottom-0 border-t-2 border-line bg-panel px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3"><div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <Button tone="plain" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={20} />Back</Button>
        {p ? <Button tone={empty(picks[p.id]) ? "plain" : "blue"} onClick={() => setStep(step + 1)}>{empty(picks[p.id]) ? "Leave this blank" : step === n - 1 ? "Review" : "Next"}<ArrowRight size={20} /></Button> : <Button size="lg" tone="marigold" disabled={busy} onClick={cast}>{busy ? "Dropping it in..." : "Cast my ballot"}</Button>}
      </div></div>
      <Modal open={!!reading} onClose={() => setReading(null)} title={reading?.name ?? ""}>{reading && <><p className="mb-3 font-display text-xl font-semibold">{reading.tagline}</p><p className="whitespace-pre-line">{reading.manifesto || "No pitch written."}</p></>}</Modal>
    </div>
  );
}
function Summary({ p, c }: { p: BallotPosition; c?: Choice | null }) {
  const name = (id: string) => (id === NOTA ? "None of the above" : p.candidates.find((x) => x.id === id)?.name);
  if (empty(c)) return <p className="font-display text-xl font-bold text-soft">Left blank</p>;
  const lines = "picks" in c! ? c.picks.map((id) => name(id)) : "ranking" in c! ? c.ranking.map((id, i) => `${i + 1}. ${name(id)}`) : "scores" in c! ? Object.entries(c.scores).map(([id, v]) => `${name(id)}: ${v}`) : "points" in c! ? Object.entries(c.points).filter(([, v]) => v).map(([id, v]) => `${name(id)}: ${plural(v, "point")}`) : Object.entries((c as { yesno: Record<string, string> }).yesno).map(([id, v]) => `${name(id)}: ${v}`);
  return <>{lines.map((l) => <p key={l} className="font-display text-xl font-bold leading-snug">{l}</p>)}</>;
}

const Info = ({ c }: { c: C }) => <span className="flex min-w-0 flex-1 items-center gap-4"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-16 w-16 sm:h-20 sm:w-20" /><span className="min-w-0"><span className="block font-display text-xl font-bold leading-tight">{c.name}</span><span className="line-clamp-2 font-sans text-base font-normal leading-snug text-soft">{c.tagline}</span></span></span>;
const Read = ({ c, onRead }: { c: C; onRead: (c: C) => void }) => <button type="button" onClick={() => onRead(c)} className="mt-1 px-2 font-semibold text-blue-text underline">Read {c.name.split(" ")[0]}'s pitch</button>;

function Chooser({ p, value, onChange, onRead }: { p: BallotPosition; value: Choice | null; onChange: (c: Choice | null) => void; onRead: (c: C) => void }) {
  const row = "tile flex flex-wrap items-center gap-x-4 gap-y-3 p-4";

  if (p.method === "plurality" || p.method === "approval") {
    const picks = value && "picks" in value ? value.picks : [], max = p.method === "approval" ? Infinity : p.config.maxChoices ?? p.seats;
    const toggle = (id: string) => {
      if (picks.includes(id)) return onChange({ picks: picks.filter((x) => x !== id) });
      if (id === NOTA || max === 1) return onChange({ picks: [id] });
      const rest = picks.filter((x) => x !== NOTA);
      if (rest.length >= max) return void toast(`You can pick ${max}. Unpick someone first.`);
      onChange({ picks: [...rest, id] });
    };
    const stamp = (on: boolean) => <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[3px]", on ? "border-blue" : "border-line")}>{on && <Check size={38} strokeWidth={4.5} className="animate-stamp text-blue-text" />}</span>;
    return <div className="space-y-4" role="group" aria-label="Candidates">{p.candidates.map((c) => { const on = picks.includes(c.id); return <div key={c.id}><button type="button" role={max === 1 ? "radio" : "checkbox"} aria-checked={on} data-on={on} onClick={() => toggle(c.id)} className={cn("key !flex w-full !justify-start gap-4 border-[3px] bg-panel p-4 text-left", on ? "border-blue [--key-edge:rgb(var(--blue-deep))]" : "border-line")}><Info c={c} /><Symbol id={c.symbol} size={34} className="shrink-0 text-soft" />{stamp(on)}</button><Read c={c} onRead={onRead} /></div>; })}
      {p.config.nota && <button type="button" role={max === 1 ? "radio" : "checkbox"} aria-checked={picks.includes(NOTA)} onClick={() => toggle(NOTA)} className={cn("key !flex w-full !justify-between border-[3px] bg-panel p-4 text-left text-xl", picks.includes(NOTA) ? "border-blue" : "border-line")}>None of the above{stamp(picks.includes(NOTA))}</button>}</div>;
  }
  if (p.method === "ranked" || p.method === "borda") {
    const ranking = value && "ranking" in value ? value.ranking : [];
    const move = (i: number, d: number) => { const r = [...ranking]; [r[i], r[i + d]] = [r[i + d], r[i]]; onChange({ ranking: r }); };
    const list = [...ranking.map((id) => p.candidates.find((c) => c.id === id)!), ...p.candidates.filter((c) => !ranking.includes(c.id))];
    return <ol className="space-y-4">{list.map((c) => { const i = ranking.indexOf(c.id), on = i >= 0; return <li key={c.id}><div className={cn(row, "flex-nowrap border-[3px]", on && "border-blue")}><button type="button" aria-label={on ? `${c.name}, ranked ${i + 1}. Remove` : `Rank ${c.name} number ${ranking.length + 1}`} onClick={() => onChange({ ranking: on ? ranking.filter((x) => x !== c.id) : [...ranking, c.id] })} className="flex min-w-0 flex-1 items-center gap-4 text-left"><span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[3px] font-display text-2xl font-bold", on ? "border-blue bg-blue text-white" : "border-dashed border-line text-soft/60")}>{on ? i + 1 : ranking.length + 1}</span><Info c={c} /></button>{on && <span className="flex shrink-0 flex-col gap-1"><button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.name} up`} className="rounded-lg bg-well p-1.5 disabled:opacity-30"><ArrowUp size={20} /></button><button type="button" disabled={i === ranking.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.name} down`} className="rounded-lg bg-well p-1.5 disabled:opacity-30"><ArrowDown size={20} /></button></span>}</div><Read c={c} onRead={onRead} /></li>; })}</ol>;
  }
  if (p.method === "score") {
    const scores = value && "scores" in value ? value.scores : {}, max = p.config.scoreMax ?? 5;
    return <div className="space-y-4">{p.candidates.map((c) => <div key={c.id}><div className={row}><Info c={c} /><div role="radiogroup" aria-label={`Score for ${c.name}`} className="flex flex-wrap gap-1.5">{Array.from({ length: max + 1 }, (_, v) => <button type="button" key={v} role="radio" aria-checked={scores[c.id] === v} onClick={() => onChange({ scores: { ...scores, [c.id]: v } })} className={cn("tnum h-11 w-11 rounded-xl border-2 font-display text-xl font-bold", scores[c.id] === v ? "border-blue bg-blue text-white" : "border-line hover:bg-well")}>{v}</button>)}</div></div><Read c={c} onRead={onRead} /></div>)}<p className="text-soft">Anyone you leave unscored counts as 0.</p></div>;
  }
  if (p.method === "points") {
    const points = value && "points" in value ? value.points : {}, budget = p.config.budget ?? 10, left = budget - Object.values(points).reduce((a, b) => a + b, 0);
    const set = (id: string, v: number) => { const x = { ...points, [id]: v }; if (!v) delete x[id]; onChange({ points: x }); };
    return <div className="space-y-4"><p className="sticky top-2 z-10 w-fit rounded-xl bg-[#17153b] px-4 py-2 font-display text-lg font-bold text-white" aria-live="polite">{plural(left, "point")} left</p>{p.candidates.map((c) => { const v = points[c.id] ?? 0; return <div key={c.id}><div className={row}><Info c={c} /><div className="flex items-center gap-2"><Button tone="plain" size="sm" disabled={!v} onClick={() => set(c.id, v - 1)} aria-label={`Take a point from ${c.name}`}><Minus /></Button><span className="tnum w-10 text-center font-display text-3xl font-bold">{v}</span><Button tone="plain" size="sm" disabled={!left} onClick={() => set(c.id, v + 1)} aria-label={`Give ${c.name} a point`}><Plus /></Button></div></div><Read c={c} onRead={onRead} /></div>; })}</div>;
  }
  const yesno = value && "yesno" in value ? value.yesno : {};
  return <div className="space-y-4">{p.candidates.map((c) => <div key={c.id}><div className={row}><Info c={c} /><div role="radiogroup" aria-label={`Vote on ${c.name}`} className="flex gap-3">{(["yes", "no"] as const).map((v) => <Button key={v} role="radio" aria-checked={yesno[c.id] === v} tone={yesno[c.id] !== v ? "plain" : v === "yes" ? "leaf" : "danger"} onClick={() => onChange({ yesno: { ...yesno, [c.id]: v } })}>{v === "yes" ? <ThumbsUp size={20} /> : <ThumbsDown size={20} />}{v === "yes" ? "Yes" : "No"}</Button>)}</div></div><Read c={c} onRead={onRead} /></div>)}</div>;
}

export function ReceiptCard({ r, children }: { r: Receipt; children: React.ReactNode }) {
  const text = `Ballot receipt\nElection: ${r.title}\nReceipt: ${r.receipt}\nFingerprint: ${r.fingerprint}\nCheck it at: ${window.location.origin}/verify\n`;
  return (
    <main className="mx-auto max-w-xl px-4 py-6 text-center">
      <CastScene className="h-[300px] sm:h-[340px]" /><h1 className="text-5xl">It's in the box</h1><p className="mt-2 text-lg text-soft">{r.xp > 0 ? `Thanks for voting. That's ${r.xp} XP for you.` : "Thanks for voting."}</p>
      <div className="tile relative mt-6 border-dashed p-6"><h2 className="text-lg text-soft">Your secret receipt</h2><p className="tnum my-2 select-all font-display text-3xl font-bold tracking-wider sm:text-4xl">{r.receipt}</p><p className="leading-snug text-soft">Save it now. It's shown once, and nobody can look it up for you. It proves your ballot was counted, not who you picked.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3"><Button tone="plain" size="sm" onClick={() => navigator.clipboard?.writeText(r.receipt).then(() => toast.success("Copied"), () => toast.error("Couldn't copy. Write it down instead."))}>Copy</Button><Button tone="plain" size="sm" onClick={() => download("ballot-receipt.txt", text, "text/plain")}>Download</Button></div></div>
      <div className="mt-7 flex flex-wrap justify-center gap-4">{children}</div>
    </main>
  );
}
