import { ArrowRight, Check, Hand, Star, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { can, METHOD_INFO, SYMBOLS, type Pawn as P } from "@shared/types";
import { shrinkImage, useAct, useApi, useAppState, type Candidate, type ElectionFull, type PositionFull } from "@/lib/api";
import { Symbol } from "@/art/symbols";
import { Tally } from "@/art/Tally";
import { Area, Avatar, Bar, Button, Card, Confirm, Countdown, Empty, Header, Input, Label, LinkButton, Loading, Modal, PhaseBadge, Problem, Tabs } from "@/ui";
import { cn, plural, when } from "@/lib/utils";
import { ResultsPanel } from "./ResultsView";
import { toast } from "sonner";

type Tab = "candidates" | "questions" | "results" | "about";
export default function ElectionPage() {
  const { id } = useParams();
  const { data: s } = useAppState();
  const { data: e, error, refetch } = useApi<ElectionFull>(`/elections/${id}`, { every: 20_000 });
  const [tab, setTab] = useState<Tab | null>(null);
  if (error) return <Problem error={error} retry={refetch} />;
  if (!e) return <Loading />;
  const staff = can(s?.user?.role, "elections") && s?.user?.via !== "code";
  const now: Tab = tab ?? (e.can_see_results && e.phase === "published" ? "results" : "candidates");
  const turnout = e.eligible ? (e.voted_count / e.eligible) * 100 : 0;
  return (
    <>
      <Header back={{ to: "/app/elections", label: "Elections" }} title={e.title} sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><PhaseBadge phase={e.phase} />{e.phase === "voting" && e.closes_at && <span>Closes in <Countdown to={e.closes_at} /></span>}{e.phase === "campaign" && e.opens_at && <span>Voting opens {when(e.opens_at)}</span>}</span>}>
        {staff && <LinkButton tone="plain" to={`/manage/elections/${e.id}`}>Manage</LinkButton>}
        {e.me.needs_vote && <LinkButton size="lg" to={`/app/elections/${e.id}/vote`}>Vote now <ArrowRight /></LinkButton>}
      </Header>
      {["voting", "closed"].includes(e.phase) && <Card className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 !py-4"><div className="min-w-[200px] flex-1"><div className="mb-1 flex justify-between font-semibold"><span>{plural(e.voted_count, "ballot")} in the box</span><span className="tnum">{Math.round(turnout)}% of {e.eligible}</span></div><Bar value={turnout} label="Turnout" /></div>{e.me.voted && <span className="flex items-center gap-2 font-display text-lg font-bold text-leaf"><Check strokeWidth={3.5} />You've voted</span>}</Card>}
      <Tabs value={now} onChange={setTab} tabs={[{ id: "candidates", label: "Candidates" }, ...(e.qa ? [{ id: "questions" as const, label: "Questions" }] : []), { id: "results", label: "Results" }, { id: "about", label: "How it works" }]} />
      {now === "candidates" && <div className="space-y-8">{e.positions.map((p) => <PositionBlock key={p.id} e={e} p={p} />)}</div>}
      {now === "questions" && <Questions e={e} staff={staff} />}
      {now === "results" && (e.can_see_results ? <ResultsPanel id={e.id} live={e.phase === "voting"} /> : <Empty mood="guard" title={e.phase === "closed" ? "Counting is under way" : "The box is sealed"}><p>{e.phase === "closed" ? "Staff are checking the count. Results will appear here once they're declared." : "Nobody can see votes until voting closes, not even the people running it."}</p></Empty>)}
      {now === "about" && <About e={e} />}
    </>
  );
}

function PositionBlock({ e, p }: { e: ElectionFull; p: PositionFull }) {
  const [open, setOpen] = useState<Candidate | null>(null), [stand, setStand] = useState(false);
  const { act } = useAct();
  const mine = p.candidates.find((c) => c.mine);
  const canStand = e.phase === "nominations" && e.nomination === "open" && p.i_can_stand && !mine;
  const list = p.candidates.filter((c) => c.status === "approved" || c.mine);
  const read = (c: Candidate) => { setOpen(c); if (!c.mine && c.status === "approved" && !e.me.met.includes(c.id)) void act("POST", `/candidates/${c.id}/meet`); };
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl">{p.title}</h2><p className="text-soft">{METHOD_INFO[p.method].label}{p.seats > 1 && `, ${p.seats} seats`}{!!p.config.panelWeight && `, interviews count for ${p.config.panelWeight}%`}{p.description && `. ${p.description}`}</p></div>{canStand && <Button tone="marigold" onClick={() => setStand(true)}><Hand size={20} />Stand for this</Button>}</div>
      {mine && mine.status !== "approved" && <div className={cn("mb-3 rounded-2xl px-4 py-3", mine.status === "rejected" ? "bg-tomato/15" : "bg-marigold/25")}>{mine.status === "pending" ? "Your nomination is in. An election officer will review it." : mine.status === "rejected" ? <>Your nomination wasn't accepted: {mine.reason}</> : "You withdrew from this position."}</div>}
      {list.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((c) => (
        <button key={c.id} onClick={() => read(c)} className="key !flex !items-center !justify-start gap-4 border-2 border-line bg-panel p-4 text-left"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-20 w-20" /><span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-xl leading-tight">{c.name}</span><span className="mt-0.5 line-clamp-2 font-sans text-base font-normal leading-snug text-soft">{c.tagline || "No tagline yet"}</span></span><span className="self-start text-soft"><Symbol id={c.symbol} /></span></button>
      ))}</div> : <Card><Empty mood="wave" title="Nobody yet"><p>{e.phase === "nominations" ? "Nominations are open. This could be you." : "No approved candidates for this position."}</p></Empty></Card>}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""}>{open && <CandidateSheet c={p.candidates.find((x) => x.id === open.id) ?? open} locked={!["draft", "nominations", "campaign"].includes(e.phase)} />}</Modal>
      <Modal open={stand} onClose={() => setStand(false)} title={`Stand for ${p.title}`}><CampaignForm url={`/positions/${p.id}/nominate`} method="POST" action="Send my nomination" done="Nomination sent" onDone={() => setStand(false)} /></Modal>
    </section>
  );
}
function CandidateSheet({ c, locked }: { c: Candidate; locked: boolean }) {
  const [edit, setEdit] = useState(false), [bye, setBye] = useState(false);
  const { act, busy } = useAct();
  if (edit) return <CampaignForm url={`/candidates/${c.id}`} method="PATCH" start={c} action="Save changes" done="Campaign updated" onDone={() => setEdit(false)} />;
  return <><div className="mb-5 flex items-center gap-5"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-28 w-28" /><div><p className="font-display text-xl font-semibold leading-tight">{c.tagline}</p><p className="mt-2 flex items-center gap-2 text-soft"><Symbol id={c.symbol} />Ballot symbol: {c.symbol}</p></div></div><p className="whitespace-pre-line">{c.manifesto || "This candidate hasn't written a pitch yet."}</p>
    {c.mine && !locked && c.status !== "withdrawn" && <div className="mt-6 flex flex-wrap gap-3"><Button onClick={() => setEdit(true)}>Edit my campaign</Button><Button tone="plain" onClick={() => setBye(true)}>Withdraw</Button></div>}
    <Confirm open={bye} onClose={() => setBye(false)} title="Withdraw from this election?" body="Your name comes off the ballot. An election officer would have to put you back." action="Withdraw" danger busy={busy} onYes={async () => { if (await act("POST", `/candidates/${c.id}/status`, { status: "withdrawn" }, "You've withdrawn")) setBye(false); }} /></>;
}
export function CampaignForm({ url, method, start, action, done, onDone, name: withName }: { url: string; method: string; start?: Partial<Candidate>; action: string; done: string; onDone: () => void; name?: boolean }) {
  const [f, setF] = useState({ name: start?.name ?? "", tagline: start?.tagline ?? "", manifesto: start?.manifesto ?? "", symbol: start?.symbol ?? "", photo: start?.photo ?? (null as string | null) });
  const { act, busy } = useAct();
  const { data: s } = useAppState();
  const upload = async (file?: File) => { if (!file) return; try { const r = await act("POST", "/uploads", { data: await shrinkImage(file) }); if (r) setF((x) => ({ ...x, photo: r.url })); } catch (e) { toast.error((e as Error).message); } };
  return (
    <form className="space-y-4" onSubmit={async (ev) => { ev.preventDefault(); const { name, symbol, ...rest } = f; if (await act(method, url, { ...rest, ...(symbol ? { symbol } : {}), ...(withName ? { name } : {}) }, done)) onDone(); }}>
      {withName && <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
      <Input label="Tagline" maxLength={120} placeholder="Open labs until nine" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} hint="One line people will remember." />
      <Area label="Your pitch" rows={6} maxLength={6000} value={f.manifesto} onChange={(e) => setF({ ...f, manifesto: e.target.value })} hint="What will you do, and how will people know you did it?" />
      <Label label="Ballot symbol" hint="Shown next to the name on the ballot. Leave empty and we'll pick a free one."><div className="flex flex-wrap gap-1.5">{SYMBOLS.map((x) => <button type="button" key={x} aria-pressed={f.symbol === x} aria-label={x} onClick={() => setF({ ...f, symbol: x })} className={cn("rounded-xl border-2 p-2", f.symbol === x ? "border-blue bg-blue text-white" : "border-line hover:bg-well")}><Symbol id={x} /></button>)}</div></Label>
      {s?.user?.via !== "code" && <Label label="Photo (optional)" hint="Without one, the pawn stands in."><div className="flex items-center gap-3">{f.photo && <img src={f.photo} alt="" className="h-14 w-14 rounded-xl object-cover" />}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files?.[0])} className="min-w-0 text-[15px]" />{f.photo && <button type="button" className="font-semibold text-tomato underline" onClick={() => setF({ ...f, photo: null })}>Remove</button>}</div></Label>}
      <Button type="submit" className="w-full" disabled={busy}>{action}</Button>
    </form>
  );
}

interface Q { id: string; author: string; body: string; hidden: boolean; votes: number; mine: boolean; answers: { candidate_id: string; name: string; pawn: P; body: string }[] }
function Questions({ e, staff }: { e: ElectionFull; staff: boolean }) {
  const { data } = useApi<Q[]>(`/elections/${e.id}/questions`, { every: 15_000 });
  const [text, setText] = useState(""), [reply, setReply] = useState<{ q: string; body: string } | null>(null);
  const { act, busy } = useAct();
  const open = ["nominations", "campaign", "voting"].includes(e.phase);
  const me = e.positions.flatMap((p) => p.candidates).find((c) => c.mine && c.status === "approved");
  if (!data) return <Loading />;
  return (
    <div className="space-y-5">
      {open && (e.me.voter || staff) && <Card><form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={async (ev) => { ev.preventDefault(); if (await act("POST", `/elections/${e.id}/questions`, { body: text }, "Question posted")) setText(""); }}><div className="flex-1"><Input label="Ask every candidate" maxLength={400} value={text} onChange={(x) => setText(x.target.value)} placeholder="How will you make sure first years get heard?" /></div><Button type="submit" disabled={busy || text.trim().length < 5}>Ask</Button></form></Card>}
      {data.length === 0 && <Card><Empty mood="think" title="No questions yet"><p>{open ? "Ask the first one. Your name will be shown next to it." : "Nobody asked anything this time."}</p></Empty></Card>}
      {data.map((q) => (
        <Card key={q.id} className={cn(q.hidden && "opacity-60")}>
          <div className="flex gap-4"><button disabled={!open} onClick={() => act("POST", `/questions/${q.id}/upvote`)} aria-pressed={q.mine} aria-label={`Upvote, ${q.votes} so far`} className={cn("flex h-fit shrink-0 flex-col items-center rounded-xl border-2 px-3 py-1.5 font-display font-bold", q.mine ? "border-blue bg-blue text-white" : "border-line")}><ThumbsUp size={18} /><span className="tnum">{q.votes}</span></button>
            <div className="min-w-0 flex-1"><p className="font-display text-xl font-semibold leading-snug">{q.body}</p><p className="text-soft">{q.author}{q.hidden && ", hidden from voters"}</p>
              {q.answers.map((a) => <div key={a.candidate_id} className="mt-3 flex gap-3"><Avatar pawn={a.pawn} name={a.name} className="h-10 w-10 rounded-xl" /><div className="rounded-2xl rounded-tl-sm bg-well px-4 py-2"><strong>{a.name}</strong><p className="whitespace-pre-line leading-snug">{a.body}</p></div></div>)}
              <div className="mt-3 flex flex-wrap gap-4 font-semibold text-blue-text">{me && open && reply?.q !== q.id && <button className="underline" onClick={() => setReply({ q: q.id, body: q.answers.find((a) => a.candidate_id === me.id)?.body ?? "" })}>{q.answers.some((a) => a.candidate_id === me.id) ? "Edit my answer" : "Answer"}</button>}{staff && <button className="underline" onClick={() => act("POST", `/questions/${q.id}/hide`, { hidden: !q.hidden })}>{q.hidden ? "Show again" : "Hide"}</button>}</div>
              {reply?.q === q.id && me && <form className="mt-3 space-y-3" onSubmit={async (ev) => { ev.preventDefault(); if (await act("POST", `/questions/${q.id}/answer`, { candidate_id: me.id, body: reply.body }, "Answer posted")) setReply(null); }}><Area label="Your answer" maxLength={1500} rows={3} value={reply.body} onChange={(x) => setReply({ ...reply, body: x.target.value })} /><Button type="submit" size="sm" disabled={busy || !reply.body.trim()}>Post answer</Button></form>}
            </div></div>
        </Card>
      ))}
    </div>
  );
}
function About({ e }: { e: ElectionFull }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]"><Card className="space-y-5">{e.description && <p className="whitespace-pre-line text-lg">{e.description}</p>}{e.positions.map((p) => <div key={p.id}><h3 className="text-xl">{p.title}</h3><p>{METHOD_INFO[p.method].blurb}{p.config.nota && " You can also pick none of the above."}{!!p.config.panelWeight && ` The interview panel's score counts for ${p.config.panelWeight}% of the final result.`}</p></div>)}</Card>
      <Card><Tally mood="guard" className="mx-auto h-28" /><h3 className="mt-3 text-xl">How your vote stays secret</h3><ul className="mt-2 space-y-2 leading-snug"><li className="flex gap-2"><Star size={18} className="mt-0.5 shrink-0 fill-marigold text-marigold" />The server notes that you voted, and stores your ballot somewhere else with no name or time on it.</li><li className="flex gap-2"><Star size={18} className="mt-0.5 shrink-0 fill-marigold text-marigold" />You get a receipt. It proves your ballot is in the box without showing what you picked.</li><li className="flex gap-2"><Star size={18} className="mt-0.5 shrink-0 fill-marigold text-marigold" />When voting closes, the box is sealed with a code that changes if any ballot does.</li></ul>{e.quorum > 0 && <p className="mt-4 font-semibold">At least {e.quorum}% of voters must take part.</p>}</Card></div>
  );
}
