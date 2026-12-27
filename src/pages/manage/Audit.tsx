import { BadgeCheck, Download, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useApi } from "@/lib/api";
import { Button, Card, Empty, Header, Loading, Problem, keyClass } from "@/ui";
import { when } from "@/lib/utils";

interface A { seq: number; at: string; actor: string; action: string; target: string; detail: Record<string, unknown>; hash: string }
const NAMES: Record<string, string> = { "election.draft": "Moved back to draft", "election.nominations": "Nominations opened", "election.campaign": "Campaign started", "election.voting": "Voting opened", "election.sealed": "Ballot box sealed", "election.closed": "Voting closed", "election.published": "Results declared", "election.runoff": "Run-off created", "position.tiebreak": "Tie settled", "people.codes_issued": "Voting codes issued", "server.setup": "Server set up", "server.backup": "Backup", "server.demo_loaded": "Demo loaded", "server.legacy_import": "Old dashboard imported", "person.password_reset": "Password reset", "person.registered": "Asked to join" };
const words = (a: string) => NAMES[a] ?? a.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());
const show = (v: unknown) => (Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
export default function Audit() {
  const [q, setQ] = useState(""), [before, setBefore] = useState<number[]>([]);
  const cur = before[before.length - 1];
  const { data, error } = useApi<A[]>(`/audit?q=${encodeURIComponent(q)}${cur ? `&before=${cur}` : ""}`);
  const check = useApi<{ ok: boolean; entries: number; brokenAt: number | null; head: string }>("/audit/verify");
  if (error) return <Problem error={error} />;
  return (
    <>
      <Header title="Audit log" sub="Everything staff do is recorded here. Votes are not, so this can't reveal anyone's choice."><a className={keyClass({ tone: "plain" })} href="/api/audit.csv"><Download size={19} />Download</a></Header>
      {check.data && <Card className="mb-5"><p className="flex items-center gap-3 font-display text-xl font-bold">{check.data.ok ? <BadgeCheck className="shrink-0 text-leaf" /> : <TriangleAlert className="shrink-0 text-tomato" />}{check.data.ok ? `All ${check.data.entries} entries are intact` : `The log was altered at entry ${check.data.brokenAt}`}</p><p className="mt-1 text-soft">Each entry carries a hash of the one before, so changing any of them breaks the chain. Write down the latest hash to prove nothing was rewritten later.</p><p className="mt-1 break-all font-mono text-sm text-soft">{check.data.head}</p></Card>}
      <input aria-label="Search the log" className="field mb-4 !bg-panel" placeholder="Search by person, action or subject" value={q} onChange={(e) => { setQ(e.target.value); setBefore([]); }} />
      {!data ? <Loading /> : <Card className="!p-0">{data.length ? <ol className="divide-y-2 divide-line">{data.map((r) => <li key={r.seq} className="grid gap-x-5 px-5 py-3 sm:grid-cols-[60px_1fr_auto]"><span className="tnum text-soft">{r.seq}</span><span className="min-w-0"><strong>{words(r.action)}</strong>: {r.target}<span className="block break-words text-[15px] text-soft">By {r.actor}{Object.entries(r.detail).filter(([, v]) => v !== "" && !(Array.isArray(v) && !v.length)).map(([k, v]) => `. ${words(k)}: ${show(v)}`).join("")}</span></span><time className="text-[15px] text-soft" dateTime={r.at}>{when(r.at)}</time></li>)}</ol> : <Empty title="Nothing matches"><p>Try another word.</p></Empty>}</Card>}
      <div className="mt-5 flex justify-between">{before.length > 0 ? <Button tone="plain" onClick={() => setBefore(before.slice(0, -1))}>Newer</Button> : <span />}{data?.length === 100 && <Button tone="plain" onClick={() => setBefore([...before, data[99].seq])}>Older</Button>}</div>
    </>
  );
}
