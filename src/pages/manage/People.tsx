import { Download, KeyRound, Plus, Printer, Search, Upload } from "lucide-react";
import QR from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { can, ORG_KINDS, ROLE_INFO, ROLES, type Role } from "@shared/types";
import { useAct, useApi, useAppState, type ElectionListItem, type Person } from "@/lib/api";
import { Avatar, Button, Card, Empty, Header, Input, Loading, Modal, Problem, Select, Tabs, Toggle } from "@/ui";
import { cn, download, parseCsv, plural } from "@/lib/utils";
import { toast } from "sonner";

interface Slip { name: string; identifier: string | null; department: string; code: string }
export default function People() {
  const { data: s } = useAppState();
  const { data, error } = useApi<Person[]>("/people");
  const [q, setQ] = useState(""), [tab, setTab] = useState<"all" | "staff" | "pending">("all"), [limit, setLimit] = useState(60);
  const [edit, setEdit] = useState<Person | "new" | null>(null), [imp, setImp] = useState(false), [codes, setCodes] = useState(false), [slips, setSlips] = useState<Slip[] | null>(null);
  const { act, busy } = useAct();
  const manage = can(s?.user?.role, "people");
  const list = useMemo(() => (data ?? []).filter((p) => (tab === "pending" ? p.status === "pending" : tab === "staff" ? p.role !== "voter" && p.status !== "pending" : p.status !== "pending") && `${p.name} ${p.email} ${p.identifier} ${p.department} ${Object.values(p.attributes).join(" ")}`.toLowerCase().includes(q.toLowerCase())), [data, q, tab]);
  if (error) return <Problem error={error} />;
  if (!data || !s) return <Loading />;
  if (slips) return <Slips slips={slips} org={s.org.name} onDone={() => setSlips(null)} />;
  const k = ORG_KINDS[s.org.kind], pending = data.filter((p) => p.status === "pending").length;
  return (
    <>
      <Header title="People" sub={`${plural(data.filter((p) => p.status === "active").length, "active account")}.`}>{manage && <><Button tone="plain" onClick={() => setImp(true)}><Upload size={19} />Import</Button><Button tone="plain" onClick={() => setCodes(true)}><KeyRound size={19} />Voting codes</Button><Button tone="marigold" onClick={() => setEdit("new")}><Plus size={21} />Add person</Button></>}</Header>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "all", label: "Everyone" }, { id: "staff", label: "Staff" }, { id: "pending", label: "Waiting to join", count: pending }]} />
      <div className="relative mb-4"><Search className="absolute left-3.5 top-3.5 text-soft" size={20} /><input aria-label="Search people" className="field !bg-panel !pl-11" placeholder="Search by name, ID or department" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Card className="!p-0">{list.length ? <ul className="divide-y-2 divide-line">{list.slice(0, limit).map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5"><Avatar pawn={p.pawn} name={p.name} className="h-11 w-11" /><div className="min-w-[170px] flex-1"><p className={cn("font-display text-lg font-bold leading-tight", p.status === "disabled" && "line-through opacity-60")}>{p.name}</p><p className="break-words text-[15px] leading-snug text-soft">{[p.identifier, p.email, p.department, ...Object.entries(p.attributes).map(([a, b]) => `${a} ${b}`)].filter(Boolean).join(", ")}</p></div>{p.role !== "voter" && <span className="rounded-lg bg-[#3d3a86] px-2.5 py-0.5 font-display text-[15px] font-semibold text-white">{ROLE_INFO[p.role].label}</span>}
        {manage && (p.status === "pending" ? <span className="flex gap-2"><Button size="sm" tone="leaf" disabled={busy} onClick={() => act("PATCH", `/people/${p.id}`, { status: "active" }, `${p.name} can sign in now`)}>Approve</Button><Button size="sm" tone="plain" disabled={busy} onClick={() => act("DELETE", `/people/${p.id}`, undefined, "Request turned down")}>Turn down</Button></span> : <Button size="sm" tone="plain" onClick={() => setEdit(p)}>Edit</Button>)}</li>)}</ul> : <Empty title={q ? "Nobody matches" : tab === "pending" ? "No one is waiting" : "The roll is empty"}><p>{!q && tab !== "pending" && "Import a spreadsheet to add everyone at once."}</p></Empty>}</Card>
      {list.length > limit && <div className="mt-5 text-center"><Button tone="plain" onClick={() => setLimit(limit + 200)}>Show more ({list.length - limit})</Button></div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "Add a person" : edit?.name ?? ""}>{edit && <PersonForm p={edit === "new" ? null : edit} k={k} meRole={s.user!.role} isMe={edit !== "new" && edit.id === s.user!.id} onDone={() => setEdit(null)} />}</Modal>
      <Modal wide open={imp} onClose={() => setImp(false)} title="Import people"><Importer k={k} onDone={() => setImp(false)} /></Modal>
      <Modal open={codes} onClose={() => setCodes(false)} title="Print voting codes"><CodesForm onSlips={(x) => { setCodes(false); setSlips(x); }} /></Modal>
    </>
  );
}
function PersonForm({ p, k, meRole, isMe, onDone }: { p: Person | null; k: (typeof ORG_KINDS)[keyof typeof ORG_KINDS]; meRole: Role; isMe: boolean; onDone: () => void }) {
  const keys = [...new Set([...k.fields, ...Object.keys(p?.attributes ?? {})])];
  const [f, setF] = useState({ name: p?.name ?? "", email: p?.email ?? "", identifier: p?.identifier ?? "", department: p?.department ?? "", role: (p?.role ?? "voter") as Role, can_vote: p?.can_vote ?? true, attributes: p?.attributes ?? ({} as Record<string, string>) });
  const [pw, setPw] = useState<string | null>(null);
  const { act, busy } = useAct();
  const roles = ROLES.filter((r) => meRole === "owner" || !["owner", "admin"].includes(r) || r === p?.role);
  if (pw) return <div className="space-y-4"><p>Give {f.name} this temporary password. They'll choose their own when they first sign in.</p><p className="tnum select-all rounded-2xl bg-well py-4 text-center font-display text-3xl font-bold tracking-wider">{pw}</p><p className="text-soft">It won't be shown again.</p><Button className="w-full" onClick={onDone}>Done</Button></div>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const attributes = Object.fromEntries(Object.entries(f.attributes).filter(([, v]) => v.trim())); const r = await act(p ? "PATCH" : "POST", p ? `/people/${p.id}` : "/people", { ...f, attributes }, p ? "Saved" : undefined); if (r?.password) setPw(r.password); else if (r) onDone(); }}>
      <Input label="Full name" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2"><Input label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><Input label={k.idLabel} value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} /><Input label={k.group} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} />{keys.map((a) => <Input key={a} label={a[0].toUpperCase() + a.slice(1)} value={f.attributes[a] ?? ""} onChange={(e) => setF({ ...f, attributes: { ...f.attributes, [a]: e.target.value } })} />)}</div>
      <Select label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role, ...(!p ? { can_vote: e.target.value === "voter" } : {}) })} hint={ROLE_INFO[f.role].blurb}>{roles.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</Select>
      <Toggle label="Can vote" hint="Turn off for staff who shouldn't have a ballot." checked={f.can_vote} onChange={(can_vote) => setF({ ...f, can_vote })} />
      <Button type="submit" className="w-full" disabled={busy}>{p ? "Save" : "Add person"}</Button>
      {p && <div className="flex flex-wrap justify-between gap-3 border-t-2 border-line pt-4 font-semibold"><button type="button" className="text-blue-text underline" onClick={async () => { const r = await act("POST", `/people/${p.id}/reset`); if (r) setPw(r.password); }}>Reset password</button>{!isMe && <button type="button" className="text-tomato underline" onClick={async () => { if (await act("PATCH", `/people/${p.id}`, { status: p.status === "active" ? "disabled" : "active" }, p.status === "active" ? "Account turned off" : "Account turned on")) onDone(); }}>{p.status === "active" ? "Turn account off" : "Turn account on"}</button>}{!isMe && <button type="button" className="text-tomato underline" onClick={async () => { if (window.confirm(`Remove ${p.name} from the roll?`) && (await act("DELETE", `/people/${p.id}`, undefined, "Removed"))) onDone(); }}>Remove</button>}</div>}
    </form>
  );
}
function Importer({ k, onDone }: { k: (typeof ORG_KINDS)[keyof typeof ORG_KINDS]; onDone: () => void }) {
  const [text, setText] = useState(""), [res, setRes] = useState<{ created: number; updated: number; errors: string[]; errorCount: number } | null>(null);
  const { act, busy } = useAct();
  const rows = useMemo(() => (text.trim() ? parseCsv(text) : []), [text]);
  const cols = Object.keys(rows[0] ?? {}), sample = `name,email,identifier,department,${k.fields.join(",")}\nAsha Rao,asha@example.org,1001,Blue,${k.fields.map((_, i) => i + 1).join(",")}\n`;
  if (res) return <div className="space-y-3"><p className="font-display text-2xl font-bold">{res.created} added, {res.updated} updated</p>{res.errorCount > 0 && <><p className="font-semibold text-tomato">{plural(res.errorCount, "row")} skipped</p><ul className="max-h-48 overflow-y-auto rounded-xl bg-well p-3">{res.errors.map((e) => <li key={e}>{e}</li>)}</ul></>}<p className="text-soft">Imported people have no password yet. Print voting codes for them, or reset a password from their record.</p><Button onClick={onDone}>Done</Button></div>;
  return (
    <div className="space-y-4"><p>Choose a CSV file, or paste rows straight from Excel or Google Sheets. The first row must be headings: <strong>name</strong>, plus <strong>email</strong> or <strong>identifier</strong>. Add <strong>department</strong> and any other columns you want to use in rules. People already on the roll are updated.</p>
      <div className="flex flex-wrap items-center gap-4"><input type="file" accept=".csv,.tsv,.txt,text/csv" aria-label="CSV file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} /><button className="flex items-center gap-1.5 font-semibold text-blue-text underline" onClick={() => download("people-template.csv", sample)}><Download size={17} />Get a template</button></div>
      <textarea aria-label="Pasted rows" className="field font-mono text-sm" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={sample} />
      {rows.length > 0 && (cols.includes("name") && (cols.includes("email") || cols.includes("identifier")) ? <div className="overflow-x-auto rounded-xl bg-well p-3"><table className="w-full text-left text-[15px]"><thead><tr>{cols.map((c) => <th key={c} className="px-2 py-1">{c}</th>)}</tr></thead><tbody>{rows.slice(0, 4).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="whitespace-nowrap px-2 py-0.5">{r[c]}</td>)}</tr>)}</tbody></table></div> : <p className="font-semibold text-tomato">The headings need name, plus email or identifier. Found: {cols.join(", ")}</p>)}
      <Button className="w-full" disabled={busy || !rows.length || !cols.includes("name")} onClick={async () => { const r = await act("POST", "/people/import", { rows }); if (r) setRes(r); }}>{rows.length ? `Import ${plural(rows.length, "person", "people")}` : "Import"}</Button></div>
  );
}
function CodesForm({ onSlips }: { onSlips: (s: Slip[]) => void }) {
  const { data } = useApi<ElectionListItem[]>("/elections");
  const [election, setElection] = useState(""), [replace, setReplace] = useState(false);
  const { act, busy } = useAct();
  return <div className="space-y-4"><p>Each voter gets a slip with a personal code and a QR square. It signs them in to vote, and works in the kiosk booth. It never opens staff tools.</p><Select label="Who for" value={election} onChange={(e) => setElection(e.target.value)}><option value="">Everyone who can vote</option>{data?.filter((e) => !["published", "cancelled", "closed"].includes(e.phase)).map((e) => <option key={e.id} value={e.id}>Voters in {e.title}</option>)}</Select><Toggle label="Replace existing codes" hint="Old slips stop working straight away." checked={replace} onChange={setReplace} /><p className="rounded-xl bg-marigold/25 px-4 py-3">Codes are shown once. Print or save them before you leave the next page, and hand each slip to its owner only.</p><Button className="w-full" disabled={busy} onClick={async () => { const r = await act<Slip[]>("POST", "/people/codes", { election_id: election || undefined, only_missing: !replace }); if (r) onSlips(r); }}>Make the slips</Button></div>;
}
function Slips({ slips, org, onDone }: { slips: Slip[]; org: string; onDone: () => void }) {
  const [qr, setQr] = useState<string[]>([]);
  useEffect(() => { void Promise.all(slips.map((s) => QR.toDataURL(`${window.location.origin}/login#code=${s.code}`, { margin: 0, width: 160 }))).then(setQr, () => toast.error("Couldn't draw the QR squares. The codes still work.")); }, [slips]);
  return <><div className="no-print"><Header title={plural(slips.length, "voting slip")} sub="Print these now. You can't open this page again."><Button tone="plain" onClick={() => download("voting-codes.csv", ["name,identifier,department,code", ...slips.map((s) => [s.name, s.identifier ?? "", s.department, s.code].map((v) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`).join(","))].join("\r\n"))}><Download size={19} />Save as CSV</Button><Button tone="plain" onClick={() => window.confirm("Have you printed or saved the slips?") && onDone()}>Done</Button><Button tone="marigold" disabled={!qr.length} onClick={() => window.print()}><Printer size={20} />Print</Button></Header></div>
    <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">{slips.map((s, i) => <div key={s.code} className="flex break-inside-avoid items-center gap-4 rounded-xl border-2 border-dashed border-line bg-white p-4 text-[#17153b]">{qr[i] && <img src={qr[i]} alt="" className="h-24 w-24" />}<div className="min-w-0"><p className="font-display text-lg font-bold leading-tight">{s.name}</p><p className="text-sm">{[s.identifier, s.department].filter(Boolean).join(", ")}</p><p className="tnum mt-1 whitespace-nowrap font-display text-xl font-bold tracking-wide">{s.code}</p><p className="text-sm">{org}. {window.location.host}</p></div></div>)}</div></>;
}
