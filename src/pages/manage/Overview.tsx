import { BookOpen, Megaphone, MonitorSmartphone, Trash2, UserCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { can, PHASE_INFO } from "@shared/types";
import { useAct, useApi, useAppState, type ElectionListItem } from "@/lib/api";
import { Area, Button, Card, Empty, Header, Input, LinkButton, Loading, Modal, PhaseBadge, Problem } from "@/ui";
import { fromNow } from "@/lib/utils";

interface O { people: number; voters: number; pendingPeople: number; ballots: number; pendingCandidates: { id: string; name: string; position: string; election_id: string; election: string }[] }
export default function Overview() {
  const { data: s } = useAppState();
  const { data: o, error } = useApi<O>("/overview", { every: 15_000 });
  const { data: list } = useApi<ElectionListItem[]>("/elections", { every: 15_000 });
  const news = useApi<{ id: string; title: string; body: string; author: string; created_at: string }[]>("/announcements");
  const [post, setPost] = useState(false), [n, setN] = useState({ title: "", body: "" });
  const { act, busy } = useAct();
  if (error) return <Problem error={error} />;
  if (!o || !list || !s?.user) return <Loading />;
  const run = can(s.user.role, "elections"), order = ["voting", "closed", "campaign", "nominations", "draft", "published", "cancelled"];
  const sorted = [...list].sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase));
  const link = (e: ElectionListItem) => (run ? `/manage/elections/${e.id}` : `/app/elections/${e.id}`);
  const tasks = [
    ...(o.pendingPeople ? [{ icon: UserCheck, text: `${o.pendingPeople} waiting to join`, to: "/manage/people" }] : []),
    ...(run ? o.pendingCandidates.map((c) => ({ icon: UserPlus, text: `Review ${c.name} for ${c.position}`, to: `/manage/elections/${c.election_id}` })) : []),
    ...(run ? list.filter((e) => e.phase === "closed").map((e) => ({ icon: BookOpen, text: `Declare results for ${e.title}`, to: `/manage/elections/${e.id}` })) : []),
  ];
  return (
    <>
      <Header title="Control room" sub={`${o.voters} voters on the roll. ${o.ballots} ballots cast so far.`}>{run && <Button tone="plain" onClick={() => setPost(true)}><Megaphone size={20} />Post a notice</Button>}{run && <LinkButton to="/manage/new" tone="marigold">New election</LinkButton>}</Header>
      {o.voters === 0 && can(s.user.role, "people") && <Card className="mb-5 flex flex-wrap items-center justify-between gap-4 !bg-marigold/25"><p className="text-lg"><strong className="font-display">Start with your voters.</strong> Import a spreadsheet or add people one by one.</p><LinkButton to="/manage/people">Add people</LinkButton></Card>}
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Card className="min-w-0 self-start"><h2 className="mb-2 text-2xl">Elections</h2>{sorted.length ? <ul className="divide-y-2 divide-line">{sorted.map((e) => { const t = e.eligible ? (e.turnout / e.eligible) * 100 : 0; return <li key={e.id}><Link to={link(e)} className="-mx-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-2 py-3.5 hover:bg-well"><span className="min-w-[60%] flex-1"><span className="block font-display text-xl font-bold leading-tight">{e.title}</span><span className="text-soft">{["voting", "closed", "published"].includes(e.phase) ? `${e.turnout} of ${e.eligible} voted (${Math.round(t)}%)` : PHASE_INFO[e.phase].blurb}</span></span><PhaseBadge phase={e.phase} /></Link></li>; })}</ul> : <Empty mood="wave" title="No elections yet"><p>Pick a template and you'll have one ready in a minute.</p>{run && <LinkButton to="/manage/new" className="mt-4">Create the first one</LinkButton>}</Empty>}</Card>
        <div className="space-y-5">
          <Card><h2 className="mb-2 text-2xl">To do</h2>{tasks.length ? <ul>{tasks.map((t, i) => <li key={i}><Link to={t.to} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 font-semibold hover:bg-well"><t.icon size={21} className="shrink-0 text-blue-text" />{t.text}</Link></li>)}</ul> : <p className="text-soft">All clear.</p>}</Card>
          <Card><h2 className="mb-1 flex items-center gap-2 text-2xl"><MonitorSmartphone size={23} />Kiosk booth</h2><p className="text-soft">Open this on a shared tablet or laptop. Each voter types their code, votes and is signed out. It signs you out on that device.</p><LinkButton to="/kiosk" tone="plain" size="sm" className="mt-3">Turn this device into a booth</LinkButton></Card>
          {!!news.data?.length && <Card><h2 className="mb-2 text-2xl">Notices</h2><ul className="space-y-3">{news.data.map((a) => <li key={a.id} className="flex items-start justify-between gap-3"><span><span className="block font-semibold leading-snug">{a.title}</span><span className="text-[15px] text-soft">{a.author}, {fromNow(a.created_at)}</span></span>{run && <button aria-label={`Remove ${a.title}`} className="p-1 text-soft hover:text-tomato" onClick={() => act("DELETE", `/announcements/${a.id}`, undefined, "Notice removed")}><Trash2 size={19} /></button>}</li>)}</ul></Card>}
        </div>
      </div>
      <Modal open={post} onClose={() => setPost(false)} title="Post a notice"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act("POST", "/announcements", n, "Notice posted")) { setPost(false); setN({ title: "", body: "" }); } }}><Input label="Headline" required value={n.title} maxLength={120} onChange={(e) => setN({ ...n, title: e.target.value })} /><Area label="Message" value={n.body} maxLength={2000} onChange={(e) => setN({ ...n, body: e.target.value })} hint="Everyone who signs in will see it on their home page." /><Button type="submit" disabled={busy}>Post</Button></form></Modal>
    </>
  );
}
