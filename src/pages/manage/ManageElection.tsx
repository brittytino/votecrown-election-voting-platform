import { Check, Download, ExternalLink, Pencil, Plus, Printer, Scale, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { can, METHOD_INFO, METHODS, NEXT_PHASES, ORG_KINDS, PHASE_INFO, type Method, type Phase, type Rule } from "@shared/types";
import { canBlend } from "@shared/tally";
import { useAct, useApi, useAppState, type Candidate, type ElectionFull, type Person, type PositionFull, type Results } from "@/lib/api";
import { Symbol } from "@/art/symbols";
import { Area, Avatar, Bar, Button, Card, Confirm, Countdown, Empty, Header, Input, Label, LinkButton, Loading, Modal, PhaseBadge, Problem, Tabs, Toggle, keyClass } from "@/ui";
import { cn, plural, when } from "@/lib/utils";
import { CampaignForm } from "../ElectionPage";
import { ResultsView } from "../ResultsView";

type Tab = "ballot" | "candidates" | "settings" | "panel" | "results";
const STEPS: Phase[] = ["draft", "nominations", "campaign", "voting", "closed", "published"];
const MOVE: Partial<Record<Phase, { label: string; body: string; danger?: boolean }>> = {
  draft: { label: "Back to draft", body: "Voters won't see this election until you open it again." },
  nominations: { label: "Open nominations", body: "Eligible people can see the election and put themselves forward." },
  campaign: { label: "Start the campaign", body: "Nominations stop. Voters can read pitches and ask questions." },
  voting: { label: "Open voting", body: "The ballot locks. Positions, candidates and counting rules can't change after this." },
  closed: { label: "Close voting", body: "The box is sealed and nobody else can vote. You can't reopen it.", danger: true },
  published: { label: "Declare results", body: "Everyone who can see this election will see the results. You can't undo this." },
  cancelled: { label: "Cancel election", body: "This ends the election for good. Votes already cast won't count.", danger: true },
};

export default function ManageElection() {
  const { id } = useParams();
  const { data: e, error, refetch } = useApi<ElectionFull>(`/elections/${id}`, { every: 10_000 });
  const [tab, setTab] = useState<Tab>("ballot"), [to, setTo] = useState<Phase | null>(null), [del, setDel] = useState(false);
  const { act, busy } = useAct();
  const nav = useNavigate();
  if (error) return <Problem error={error} retry={refetch} />;
  if (!e) return <Loading />;
  const locked = !["draft", "nominations", "campaign"].includes(e.phase), at = STEPS.indexOf(e.phase);
  const next = e.phase === "draft" ? (e.nomination === "open" ? "nominations" : "campaign") : STEPS[at + 1], options = NEXT_PHASES[e.phase];
  const pending = e.positions.flatMap((p) => p.candidates).filter((c) => c.status === "pending").length;
  const turnout = e.eligible ? (e.voted_count / e.eligible) * 100 : 0;
  return (
    <>
      <Header back={{ to: "/manage", label: "Control room" }} title={e.title} sub={<PhaseBadge phase={e.phase} />}><LinkButton tone="plain" size="sm" to={`/app/elections/${e.id}`}>See it as a voter</LinkButton>{e.public_page && e.phase !== "draft" && <a className={keyClass({ tone: "plain", size: "sm" })} href={`/live/${e.id}`} target="_blank" rel="noreferrer">Big screen <ExternalLink size={16} /></a>}</Header>
      <Card className="no-print mb-7">
        {e.phase !== "cancelled" && <ol className="mb-5 flex gap-1.5">{STEPS.map((s, i) => <li key={s} className="flex-1" aria-current={i === at ? "step" : undefined}><span className={cn("block h-3 rounded-md", i < at ? "bg-blue" : i === at ? "bg-marigold" : "bg-well ring-2 ring-inset ring-line")} /><span className={cn("mt-1 hidden font-display text-[15px] font-semibold sm:block", i === at ? "" : "text-soft")}>{PHASE_INFO[s].label}</span></li>)}</ol>}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4"><div className="min-w-[220px] flex-1"><p className="text-lg">{PHASE_INFO[e.phase].blurb}{e.phase === "voting" && e.closes_at && <> Closes in <strong><Countdown to={e.closes_at} /></strong>.</>}{e.phase === "campaign" && e.opens_at && <> Opens by itself {when(e.opens_at)}.</>}</p>{["voting", "closed", "published"].includes(e.phase) && <div className="mt-2 max-w-md"><Bar value={turnout} label="Turnout" /><p className="mt-1 text-soft">{e.voted_count} of {e.eligible} voted</p></div>}{!locked && e.open_problem && <p className="mt-1 text-soft">Before voting: {e.open_problem}</p>}</div>
          <div className="flex flex-wrap gap-3">{options.filter((o) => o !== next).map((o) => <Button key={o} size="sm" tone="plain" onClick={() => setTo(o)}>{MOVE[o]!.label}</Button>)}{next && options.includes(next) && <Button tone={next === "voting" || next === "published" ? "marigold" : "blue"} disabled={next === "voting" && !!e.open_problem} onClick={() => setTo(next)}>{MOVE[next]!.label}</Button>}{["draft", "cancelled"].includes(e.phase) && <Button size="sm" tone="plain" onClick={() => setDel(true)}><Trash2 size={17} />Delete</Button>}</div></div>
      </Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "ballot", label: "Positions" }, { id: "candidates", label: "Candidates", count: pending }, { id: "settings", label: "Rules and schedule" }, ...(e.panel ? [{ id: "panel" as const, label: "Interview panel" }] : []), { id: "results", label: "Results" }]} />
      {locked && ["ballot", "candidates"].includes(tab) && <p className="mb-4 text-soft">Voting has started, so this part is locked.</p>}
      {tab === "ballot" && <Positions e={e} locked={locked} />}
      {tab === "candidates" && <Candidates e={e} locked={locked} />}
      {tab === "settings" && <SettingsTab key={e.phase} e={e} locked={locked} />}
      {tab === "panel" && <PanelTab e={e} />}
      {tab === "results" && <ResultsTab e={e} />}
      <Confirm open={!!to} onClose={() => setTo(null)} title={to ? `${MOVE[to]!.label}?` : ""} body={to && <>{MOVE[to]!.body}{to === "published" && e.phase === "closed" && " Settle any ties first."}{to === "voting" && e.live_results && " Live results are on, so people will see the running count."}</>} action={to ? MOVE[to]!.label : ""} danger={to ? MOVE[to]!.danger : false} busy={busy} onYes={async () => { if (await act("POST", `/elections/${e.id}/phase`, { to }, PHASE_INFO[to!].label)) setTo(null); }} />
      <Confirm open={del} onClose={() => setDel(false)} title="Delete this election?" body="Its positions, candidates and scorecards go too. The audit log keeps a note that it existed." action="Delete" danger busy={busy} onYes={async () => { if (await act("DELETE", `/elections/${e.id}`, undefined, "Election deleted")) nav("/manage"); }} />
    </>
  );
}

/** Field = value rules, e.g. year is 3. Suggests fields and values already on the roll. */
function RulesEditor({ rules, onChange, label, hint, disabled }: { rules: Rule[]; onChange: (r: Rule[]) => void; label: string; hint: string; disabled?: boolean }) {
  const { data: people } = useApi<Person[]>("/people"), { data: s } = useAppState();
  const fields = [...new Set(["department", ...(s ? ORG_KINDS[s.org.kind].fields : []), ...(people ?? []).flatMap((p) => Object.keys(p.attributes))])];
  const known = (f: string) => [...new Set((people ?? []).map((p) => (f === "department" ? p.department : p.attributes[f] ?? "")).filter(Boolean))].sort();
  const set = (i: number, r: Rule) => onChange(rules.map((x, k) => (k === i ? r : x)));
  return (
    <Label label={label} hint={hint}><div className="space-y-2">{rules.map((r, i) => <div key={i} className="rounded-xl border-2 border-line p-3"><div className="flex items-center gap-2"><select aria-label="Field" disabled={disabled} className="field !w-auto !py-1.5" value={r.field} onChange={(e) => set(i, { field: e.target.value, values: [] })}>{[...new Set([...fields, r.field])].map((f) => <option key={f}>{f}</option>)}</select><span className="flex-1">is one of</span><button type="button" disabled={disabled} aria-label="Remove rule" className="p-1 text-soft hover:text-tomato" onClick={() => onChange(rules.filter((_, k) => k !== i))}><X size={19} /></button></div>
      <div className="mt-2 flex flex-wrap gap-1.5">{[...new Set([...known(r.field), ...r.values])].map((v) => { const on = r.values.includes(v); return <button type="button" disabled={disabled} key={v} aria-pressed={on} onClick={() => set(i, { ...r, values: on ? r.values.filter((x) => x !== v) : [...r.values, v] })} className={cn("rounded-lg border-2 px-3 py-0.5", on ? "border-blue bg-blue text-white" : "border-line")}>{v}</button>; })}<input aria-label="Add a value" disabled={disabled} placeholder="Other value, then Enter" className="min-w-[180px] flex-1 rounded-lg border-2 border-dashed border-line bg-transparent px-3 py-0.5" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && !r.values.includes(v)) set(i, { ...r, values: [...r.values, v] }); e.currentTarget.value = ""; } }} /></div></div>)}
      {!disabled && <button type="button" className="flex items-center gap-1 font-semibold text-blue-text" onClick={() => onChange([...rules, { field: fields[0], values: [] }])}><Plus size={18} />Add a rule</button>}</div></Label>
  );
}
const ruleText = (r: Rule[]) => r.filter((x) => x.values.length).map((x) => `${x.field} ${x.values.join(" or ")}`).join(", ");

function Positions({ e, locked }: { e: ElectionFull; locked: boolean }) {
  const [edit, setEdit] = useState<PositionFull | "new" | null>(null), [gone, setGone] = useState<PositionFull | null>(null);
  const { act, busy } = useAct();
  return (
    <>
      <div className="space-y-4">{e.positions.map((p) => <Card key={p.id} className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 flex-1"><h2 className="text-2xl">{p.title}</h2><p className="mt-0.5">{METHOD_INFO[p.method].label}, {plural(p.seats, "seat")}, {plural(p.candidates.filter((c) => c.status === "approved").length, "candidate")}{p.config.panelWeight ? `, panel counts for ${p.config.panelWeight}%` : ""}{p.config.nota ? ", none of the above allowed" : ""}</p><p className="text-soft">{[p.voter_rules.length && `Voters: ${ruleText(p.voter_rules)}`, p.candidate_rules.length && `Candidates: ${ruleText(p.candidate_rules)}`].filter(Boolean).join(". ")}</p></div>{!locked && <div className="flex gap-2"><Button size="sm" tone="plain" onClick={() => setEdit(p)}><Pencil size={17} />Edit</Button><Button size="sm" tone="plain" aria-label={`Remove ${p.title}`} onClick={() => setGone(p)}><Trash2 size={17} /></Button></div>}</Card>)}</div>
      {!locked && <Button className="mt-5" onClick={() => setEdit("new")}><Plus />Add a position</Button>}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "New position" : `Edit ${edit?.title ?? ""}`}>{edit && <PositionForm e={e} p={edit === "new" ? null : edit} onDone={() => setEdit(null)} />}</Modal>
      <Confirm open={!!gone} onClose={() => setGone(null)} title={`Remove ${gone?.title}?`} body="Its candidates are removed too." action="Remove" danger busy={busy} onYes={async () => { if (await act("DELETE", `/positions/${gone!.id}`)) setGone(null); }} />
    </>
  );
}
function PositionForm({ e, p, onDone }: { e: ElectionFull; p: PositionFull | null; onDone: () => void }) {
  const [f, setF] = useState({ title: p?.title ?? "", description: p?.description ?? "", seats: p?.seats ?? 1, method: (p?.method ?? "plurality") as Method, config: p?.config ?? {}, voter_rules: p?.voter_rules ?? [], candidate_rules: p?.candidate_rules ?? [] });
  const { act, busy } = useAct();
  const cfg = (c: object) => setF({ ...f, config: { ...f.config, ...c } });
  const clean = (r: Rule[]) => r.filter((x) => x.values.length);
  return (
    <form className="space-y-5" onSubmit={async (ev) => { ev.preventDefault(); const body = { ...f, voter_rules: clean(f.voter_rules), candidate_rules: clean(f.candidate_rules) }; if (await act(p ? "PATCH" : "POST", p ? `/positions/${p.id}` : `/elections/${e.id}/positions`, body, "Position saved")) onDone(); }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]"><Input label="Title" required minLength={2} value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} placeholder="Class representative" /><Input label="Seats" type="number" min={1} max={50} value={f.seats} onChange={(x) => setF({ ...f, seats: Number(x.target.value) || 1 })} /></div>
      <Input label="Description (optional)" value={f.description} maxLength={1000} onChange={(x) => setF({ ...f, description: x.target.value })} />
      <fieldset><legend className="mb-2 font-semibold">How is the winner chosen?</legend><div className="grid gap-2 sm:grid-cols-2">{METHODS.map((m) => <label key={m} className={cn("cursor-pointer rounded-xl border-2 px-4 py-2.5 focus-within:outline focus-within:outline-[3px] focus-within:outline-blue-text", f.method === m ? "border-blue bg-blue/10" : "border-line")}><input type="radio" name="method" className="sr-only" checked={f.method === m} onChange={() => setF({ ...f, method: m })} /><span className="block font-display text-lg font-bold leading-tight">{METHOD_INFO[m].label}</span><span className="block text-[15px] leading-snug text-soft">{METHOD_INFO[m].blurb}</span></label>)}</div>{f.method === "panel" && !e.panel && <p className="mt-2 font-semibold text-tomato">Turn on the interview panel under Rules and schedule too.</p>}</fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {f.method === "plurality" && f.seats > 1 && <Input label="Picks per voter" type="number" min={1} max={50} value={f.config.maxChoices ?? f.seats} onChange={(x) => cfg({ maxChoices: Number(x.target.value) || 1 })} />}
        {f.method === "score" && <Input label="Highest score" type="number" min={2} max={10} value={f.config.scoreMax ?? 5} onChange={(x) => cfg({ scoreMax: Number(x.target.value) || 5 })} />}
        {f.method === "points" && <Input label="Points per voter" type="number" min={1} max={100} value={f.config.budget ?? 10} onChange={(x) => cfg({ budget: Number(x.target.value) || 10 })} />}
        {canBlend(f.method) && e.panel && <Input label="Interview panel's share (%)" type="number" min={0} max={90} value={f.config.panelWeight ?? 0} onChange={(x) => cfg({ panelWeight: Number(x.target.value) || 0 })} hint="The rest comes from the vote. 0 means the panel is advice only." />}
      </div>
      {(f.method === "plurality" || f.method === "approval") && <Toggle label="Offer none of the above" hint="If it beats every candidate for a single seat, nobody is elected." checked={!!f.config.nota} onChange={(nota) => cfg({ nota })} />}
      <div className="grid gap-5 sm:grid-cols-2"><RulesEditor label="Who can stand" hint="No rules means anyone in the election." rules={f.candidate_rules} onChange={(candidate_rules) => setF({ ...f, candidate_rules })} /><RulesEditor label="Who votes on this" hint="No rules means every voter in the election." rules={f.voter_rules} onChange={(voter_rules) => setF({ ...f, voter_rules })} /></div>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>Save position</Button>
    </form>
  );
}

function Candidates({ e, locked }: { e: ElectionFull; locked: boolean }) {
  const [add, setAdd] = useState<PositionFull | null>(null), [edit, setEdit] = useState<Candidate | null>(null), [no, setNo] = useState<Candidate | null>(null), [why, setWhy] = useState("");
  const { act, busy } = useAct();
  const status = (c: Candidate, s: string, reason = "") => act("POST", `/candidates/${c.id}/status`, { status: s, reason }, s === "approved" ? `${c.name} is on the ballot` : `${c.name}: ${s}`);
  return (
    <div className="space-y-6">{e.positions.map((p) => <Card key={p.id}><div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">{p.title}</h2>{!locked && <Button size="sm" tone="plain" onClick={() => setAdd(p)}><Plus size={18} />Add a candidate</Button>}</div>
      {p.candidates.length ? <ul className="divide-y-2 divide-line">{[...p.candidates].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending")).map((c) => <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} className="h-14 w-14" /><div className="min-w-[180px] flex-1"><p className="flex items-center gap-2 font-display text-lg font-bold leading-tight">{c.name}<Symbol id={c.symbol} size={18} className="text-soft" /></p><p className="line-clamp-2 leading-snug text-soft">{c.status === "rejected" ? `Rejected: ${c.reason}` : c.status === "withdrawn" ? "Withdrawn" : c.tagline || "No tagline"}</p></div>
        {!locked && <div className="flex flex-wrap gap-2">{c.status !== "approved" && <Button size="sm" tone="leaf" onClick={() => status(c, "approved")}><Check size={18} />Approve</Button>}{c.status === "pending" && <Button size="sm" tone="plain" onClick={() => { setNo(c); setWhy(""); }}>Reject</Button>}{c.status === "approved" && <Button size="sm" tone="plain" onClick={() => status(c, "withdrawn")}>Take off ballot</Button>}<Button size="sm" tone="plain" onClick={() => setEdit(c)} aria-label={`Edit ${c.name}`}><Pencil size={17} /></Button></div>}</li>)}</ul> : <p className="text-soft">No candidates yet.{e.phase === "draft" && e.nomination === "open" && " Open nominations to let people put themselves forward, or add someone yourself."}</p>}</Card>)}
      <Modal open={!!add} onClose={() => setAdd(null)} title={`Add to ${add?.title ?? ""}`}>{add && <AddCandidate p={add} onDone={() => setAdd(null)} />}</Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Edit ${edit?.name ?? ""}`}>{edit && <CampaignForm name url={`/candidates/${edit.id}`} method="PATCH" start={edit} action="Save" done="Saved" onDone={() => setEdit(null)} />}</Modal>
      <Modal open={!!no} onClose={() => setNo(null)} title={`Reject ${no?.name ?? ""}`}><form className="space-y-4" onSubmit={async (ev) => { ev.preventDefault(); if (no && (await status(no, "rejected", why))) setNo(null); }}><Area label="Reason" required value={why} onChange={(x) => setWhy(x.target.value)} hint="The candidate will see this." /><Button type="submit" tone="danger" disabled={busy}>Reject nomination</Button></form></Modal>
    </div>
  );
}
function AddCandidate({ p, onDone }: { p: PositionFull; onDone: () => void }) {
  const { data: people } = useApi<Person[]>("/people");
  const [q, setQ] = useState(""), [outside, setOutside] = useState(false);
  const { act, busy } = useAct();
  if (outside) return <CampaignForm name url={`/positions/${p.id}/candidates`} method="POST" action="Add to the ballot" done="Candidate added" onDone={onDone} />;
  const taken = new Set(p.candidates.map((c) => c.user_id));
  const hits = (people ?? []).filter((x) => x.status === "active" && !taken.has(x.id) && `${x.name} ${x.identifier} ${x.department}`.toLowerCase().includes(q.toLowerCase()));
  return <div><Input label="Find someone on the roll" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder="Name, ID or department" /><ul className="my-3 max-h-72 overflow-y-auto">{hits.slice(0, 40).map((x) => <li key={x.id}><button disabled={busy} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-well" onClick={async () => { if (await act("POST", `/positions/${p.id}/candidates`, { user_id: x.id }, `${x.name} added`)) onDone(); }}><Avatar pawn={x.pawn} name={x.name} className="h-10 w-10 rounded-xl" /><span><strong className="block leading-tight">{x.name}</strong><span className="text-soft">{[x.identifier, x.department].filter(Boolean).join(", ")}</span></span></button></li>)}{!hits.length && <li className="py-4 text-soft">Nobody matches.</li>}</ul><button className="font-semibold text-blue-text underline" onClick={() => setOutside(true)}>Add someone who isn't on the roll</button></div>;
}

const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");
const iso = (v: string) => (v ? new Date(v).toISOString() : null);
function SettingsTab({ e, locked }: { e: ElectionFull; locked: boolean }) {
  const [f, setF] = useState({ title: e.title, description: e.description, opens_at: local(e.opens_at), closes_at: local(e.closes_at), live_results: e.live_results, public_page: e.public_page, nomination: e.nomination, qa: e.qa, shuffle: e.shuffle, quorum: e.quorum, voter_rules: e.voter_rules, panel: e.panel, criteria: e.criteria });
  const { act, busy } = useAct();
  const save = () => {
    const open = { description: f.description, public_page: f.public_page, qa: f.qa };
    const closes = f.closes_at !== local(e.closes_at) ? { closes_at: iso(f.closes_at) } : {};
    return act("PATCH", `/elections/${e.id}`, locked ? { ...open, ...closes } : { ...f, opens_at: iso(f.opens_at), closes_at: iso(f.closes_at), voter_rules: f.voter_rules.filter((r) => r.values.length), criteria: f.criteria.filter((c) => c.label.trim()) }, "Saved");
  };
  return (
    <form className="grid gap-5 lg:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
      <Card className="space-y-4"><h2 className="text-2xl">Basics</h2><Input label="Title" disabled={locked} value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} /><Area label="Description" value={f.description} onChange={(x) => setF({ ...f, description: x.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Voting opens" type="datetime-local" disabled={locked} value={f.opens_at} onChange={(x) => setF({ ...f, opens_at: x.target.value })} hint="Opens by itself from the campaign stage." /><Input label="Voting closes" type="datetime-local" disabled={locked && e.phase !== "voting"} value={f.closes_at} onChange={(x) => setF({ ...f, closes_at: x.target.value })} hint="Your local time." /></div>
        <Input label="Quorum (%)" type="number" min={0} max={100} disabled={locked} value={f.quorum} onChange={(x) => setF({ ...f, quorum: Number(x.target.value) || 0 })} hint="Results show a warning below this turnout. 0 means no quorum." /></Card>
      <Card><h2 className="mb-2 text-2xl">Options</h2>
        <Toggle label="People can nominate themselves" hint="An officer still approves each one." disabled={locked} checked={f.nomination === "open"} onChange={(v) => setF({ ...f, nomination: v ? "open" : "staff" })} />
        <Toggle label="Shuffle candidates on each ballot" hint="So nobody gains from being listed first." disabled={locked} checked={f.shuffle} onChange={(shuffle) => setF({ ...f, shuffle })} />
        <Toggle label="Questions to candidates" checked={f.qa} onChange={(qa) => setF({ ...f, qa })} />
        <Toggle label="Public page and big screen" hint="Shows candidates, turnout and declared results without signing in." checked={f.public_page} onChange={(public_page) => setF({ ...f, public_page })} />
        <Toggle label="Interview panel" hint="Evaluators score candidates on the criteria below." disabled={locked} checked={f.panel} onChange={(panel) => setF({ ...f, panel })} />
        <Toggle label="Show results while voting is open" hint="Not recommended. In a small group, watching the count can reveal how someone voted." disabled={locked} checked={f.live_results} onChange={(live_results) => setF({ ...f, live_results })} /></Card>
      <Card><h2 className="mb-3 text-2xl">Who can vote</h2><RulesEditor label="Voter rules" hint={`Right now ${plural(e.eligible, "person", "people")} can vote. Save to update.`} disabled={locked} rules={f.voter_rules} onChange={(voter_rules) => setF({ ...f, voter_rules })} /></Card>
      {f.panel && <Card><h2 className="mb-3 text-2xl">Scorecard criteria</h2><ul className="space-y-2">{f.criteria.map((c, i) => <li key={c.id} className="flex gap-2"><input aria-label={`Criterion ${i + 1}`} disabled={locked} className="field !py-1.5" value={c.label} onChange={(x) => setF({ ...f, criteria: f.criteria.map((k, j) => (j === i ? { ...k, label: x.target.value } : k)) })} />{!locked && f.criteria.length > 1 && <button type="button" aria-label={`Remove ${c.label}`} className="p-1.5 text-soft hover:text-tomato" onClick={() => setF({ ...f, criteria: f.criteria.filter((_, j) => j !== i) })}><X size={19} /></button>}</li>)}</ul>{!locked && f.criteria.length < 20 && <button type="button" className="mt-3 flex items-center gap-1 font-semibold text-blue-text" onClick={() => setF({ ...f, criteria: [...f.criteria, { id: `c${Date.now()}`, label: "" }] })}><Plus size={18} />Add a criterion</button>}</Card>}
      <div className="lg:col-span-2"><Button type="submit" size="lg" disabled={busy}>Save changes</Button></div>
    </form>
  );
}

interface Cards { averages: Record<string, { score: number; reviews: number; byCriterion: Record<string, number> }>; cards: { candidate_id: string; evaluator_id: string; evaluator_name: string; scores: Record<string, number>; remarks: string }[] }
function PanelTab({ e }: { e: ElectionFull }) {
  const { data } = useApi<Cards>(`/elections/${e.id}/scorecards`);
  if (!data) return <Loading />;
  const rows = e.positions.map((p) => ({ p, cs: p.candidates.filter((c) => c.status === "approved").sort((a, b) => (data.averages[b.id]?.score ?? -1) - (data.averages[a.id]?.score ?? -1)) })).filter((x) => x.cs.length);
  if (!rows.length) return <Card><Empty title="Nobody to interview yet"><p>Approved candidates appear here and on each evaluator's panel page.</p></Empty></Card>;
  return <div className="space-y-6">{rows.map(({ p, cs }) => <Card key={p.id}><h2 className="mb-3 text-2xl">{p.title}</h2><ul className="space-y-5">{cs.map((c) => { const a = data.averages[c.id], cards = data.cards.filter((k) => k.candidate_id === c.id); return <li key={c.id}><details><summary className="flex cursor-pointer list-none items-center gap-4"><Avatar pawn={c.pawn} photo={c.photo} name={c.name} /><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><strong className="font-display text-lg">{c.name}</strong><span className="tnum font-semibold">{a ? `${(a.score / 20).toFixed(2)} / 5` : "Not scored"}</span></div><div className="h-3.5 rounded-r-[4px] bg-well"><div className="h-full rounded-r-[4px] bg-blue" style={{ width: `${a?.score ?? 0}%` }} /></div><span className="text-[15px] text-soft">{plural(cards.length, "scorecard")}{cards.length > 0 && ". Tap for detail."}</span></div></summary>
    {a && <div className="mt-3 overflow-x-auto rounded-xl bg-well p-4"><table className="tnum w-full min-w-[420px] text-left"><thead><tr className="text-soft"><th className="pb-1 font-semibold">Criterion</th>{cards.map((k) => <th key={k.evaluator_id} className="px-2 pb-1 text-right font-semibold">{k.evaluator_name.split(" ")[0]}</th>)}<th className="pb-1 text-right font-semibold">Average</th></tr></thead><tbody>{e.criteria.map((k) => <tr key={k.id} className="border-t border-line"><td className="py-1">{k.label}</td>{cards.map((x) => <td key={x.evaluator_id} className="px-2 text-right">{x.scores[k.id] ?? ""}</td>)}<td className="text-right font-bold">{a.byCriterion[k.id]?.toFixed(1)}</td></tr>)}</tbody></table>{cards.filter((k) => k.remarks).map((k) => <p key={k.evaluator_id} className="mt-3"><strong>{k.evaluator_name}:</strong> {k.remarks}</p>)}</div>}</details></li>; })}</ul></Card>)}</div>;
}

function ResultsTab({ e }: { e: ElectionFull }) {
  const { data: s } = useAppState();
  const { data, error } = useApi<Results>(e.can_see_results ? `/elections/${e.id}/results` : null, { every: e.phase === "voting" ? 5000 : undefined });
  const [tie, setTie] = useState<Results["positions"][number] | null>(null), [win, setWin] = useState<string[]>([]), [why, setWhy] = useState("");
  const { act, busy } = useAct();
  const nav = useNavigate();
  if (!e.can_see_results) return <Card><Empty mood="guard" title="The box is sealed"><p>Votes stay hidden from everyone, staff included, until voting closes.</p></Empty></Card>;
  if (error) return <Problem error={error} />;
  if (!data) return <Loading />;
  const peak = Math.max(1, ...(data.byHour ?? []).map((h) => h.n));
  const runoff = async (id: string) => { const r = await act("POST", `/positions/${id}/runoff`, {}, "Run-off created as a draft"); if (r) nav(`/manage/elections/${r.id}`); };
  return (
    <div className="space-y-5">
      {data.positions.filter((p) => p.result.tie).map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-marigold px-5 py-4 text-[#17153b]"><p className="text-lg"><strong className="font-display text-xl">{p.title} is tied.</strong> {p.result.tie!.ids.map((id) => p.candidates.find((c) => c.id === id)?.name).join(" and ")} have the same result.</p>{e.phase === "closed" && <div className="flex flex-wrap gap-3"><Button tone="plain" disabled={busy} onClick={() => runoff(p.id)}>Hold a run-off</Button><Button onClick={() => { setTie(p); setWin([]); setWhy(""); }}><Scale size={20} />Settle it</Button></div>}</div>)}
      <div className="no-print flex flex-wrap gap-3"><a className={keyClass({ tone: "plain", size: "sm" })} href={`/api/elections/${e.id}/results.csv`}><Download size={17} />Results as CSV</a>{e.seal && <a className={keyClass({ tone: "plain", size: "sm" })} href={`/api/elections/${e.id}/ballots.json`}><Download size={17} />Anonymous ballots</a>}<Button size="sm" tone="plain" onClick={() => window.print()}><Printer size={17} />Print</Button></div>
      <ResultsView data={data} live={e.phase === "voting"} />
      {!!data.byHour?.length && <Card><h3 className="text-xl">When people voted</h3><p className="mb-4 text-soft">Ballots per hour, busiest hour {peak}</p><div className="flex h-36 items-end gap-0.5 overflow-x-auto border-b-2 border-line" role="img" aria-label={data.byHour.map((h) => `${when(`${h.h}:00:00Z`)}: ${h.n}`).join("; ")}>{data.byHour.map((h) => <div key={h.h} title={`${when(`${h.h}:00:00Z`)}: ${plural(h.n, "ballot")}`} className="group flex h-full min-w-[14px] max-w-[60px] flex-1 items-end hover:bg-well"><div className="w-full rounded-t-[4px] bg-blue" style={{ height: `${(h.n / peak) * 100}%` }} /></div>)}</div><div className="mt-1 flex justify-between text-[15px] text-soft"><span>{when(`${data.byHour[0].h}:00:00Z`)}</span>{data.byHour.length > 1 && <span>{when(`${data.byHour[data.byHour.length - 1].h}:00:00Z`)}</span>}</div></Card>}
      <p className="no-print text-soft">{can(s?.user?.role, "audit") ? <>Every step is in the <Link className="underline" to="/manage/audit">audit log</Link>.</> : "Every step is in the audit log."}</p>
      <Modal open={!!tie} onClose={() => setTie(null)} title={`Settle the tie for ${tie?.title ?? ""}`}>{tie && <form className="space-y-4" onSubmit={async (ev) => { ev.preventDefault(); if (await act("POST", `/positions/${tie.id}/tiebreak`, { winners: win, reason: why }, "Tie settled")) setTie(null); }}><p className="text-soft">Follow your own rules, such as a coin toss or the chair's casting vote. Your choice and reason go in the audit log. Pick {tie.result.tie?.seats}.</p>{tie.result.tie?.ids.map((id) => { const c = tie.candidates.find((x) => x.id === id)!; return <label key={id} className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-line p-3"><input type="checkbox" className="h-6 w-6 accent-[#2438c9]" checked={win.includes(id)} onChange={(x) => setWin(x.target.checked ? [...win, id].slice(-tie.result.tie!.seats) : win.filter((w) => w !== id))} /><Avatar pawn={c.pawn} photo={c.photo} name={c.name} /><strong>{c.name}</strong></label>; })}<Input label="How was it settled?" required minLength={3} value={why} onChange={(x) => setWhy(x.target.value)} placeholder="Coin toss in front of both candidates" /><Button type="submit" disabled={busy || win.length !== tie.result.tie?.seats}>Record the decision</Button></form>}</Modal>
    </div>
  );
}
