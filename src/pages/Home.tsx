import { ArrowRight, Check, Megaphone } from "lucide-react";
import { Link } from "react-router-dom";
import { XP } from "@shared/game";
import { can } from "@shared/types";
import { useApi, useAppState, type ElectionListItem } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { Pawn } from "@/art/Pawn";
import { Bar, Card, Countdown, Empty, LinkButton, Loading, PhaseBadge, Problem } from "@/ui";
import { cn, fromNow } from "@/lib/utils";

export default function Home() {
  const { data } = useAppState();
  const { data: list, error, refetch } = useApi<ElectionListItem[]>("/elections", { every: 30_000 });
  const news = useApi<{ id: string; title: string; body: string; author: string; created_at: string }[]>("/announcements");
  if (error) return <Problem error={error} retry={refetch} />;
  if (!list || !data?.user) return <Loading />;
  const me = data.user, first = me.name.split(" ")[0];
  const todo = list.filter((e) => e.needs_vote);
  const active = list.filter((e) => ["voting", "campaign", "nominations", "closed"].includes(e.phase) && !e.needs_vote);
  const out = list.filter((e) => e.phase === "published").slice(0, 3);
  const got = (k: string) => (me.badges.find((b) => b.kind === k)?.have ?? 0) > 0;
  const missions = [
    { kind: "profile", text: "Style your pawn", to: "/app/profile" },
    { kind: "meet", text: "Read a candidate's pitch", to: "/app/elections" },
    { kind: "question", text: "Ask a candidate something", to: "/app/elections" },
    ...(me.can_vote ? [{ kind: "vote", text: "Cast a ballot", to: todo[0] ? `/app/elections/${todo[0].id}/vote` : "/app/elections" }, { kind: "verify", text: "Check your ballot receipt", to: "/verify" }] : []),
  ].filter((m) => me.via !== "code" || m.kind !== "question");
  return (
    <>
      {todo.length > 0 ? todo.map((e, i) => (
        <section key={e.id} className={cn("relative mb-5 grid items-center overflow-hidden rounded-[28px] bg-marigold text-[#17153b] sm:grid-cols-[1fr_auto]", i > 0 && "sm:grid-cols-1")}>
          <div className="p-6 sm:p-9"><h1 className="text-4xl sm:text-5xl">{i === 0 ? `${first}, your vote is waiting` : e.title}</h1><p className="mt-2 max-w-lg text-lg leading-snug">{i === 0 && <strong>{e.title}. </strong>}{e.positions.length} on the ballot: {e.positions.map((p) => p.title).join(", ")}.</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2"><LinkButton size="lg" to={`/app/elections/${e.id}/vote`}>Vote now <ArrowRight /></LinkButton>{e.closes_at && <span className="font-display font-semibold">Closes in <Countdown to={e.closes_at} /></span>}</div></div>
          {i === 0 && <Tally mood="wave" className="mx-auto hidden h-60 translate-y-3 pr-10 sm:block" />}
        </section>
      )) : (
        <section className="mb-5 flex items-center gap-5 rounded-[28px] bg-panel p-6 ring-2 ring-inset ring-line sm:p-8"><Pawn pawn={me.pawn} className="h-28 shrink-0 sm:h-36" /><div><h1 className="text-4xl sm:text-5xl">Hello, {first}</h1><p className="mt-1 text-lg text-soft">{me.can_vote ? "Nothing needs your vote right now." : "You're on the crew, so you don't have a ballot."}</p>{can(me.role, "monitor") && me.via !== "code" && <LinkButton to="/manage" className="mt-4">Open the control room</LinkButton>}</div></section>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-5">
          <Card><h2 className="mb-2 text-2xl">What's happening</h2>{active.length ? <ul className="divide-y-2 divide-line">{active.map((e) => <Row key={e.id} e={e} />)}</ul> : <Empty title="All quiet"><p>New elections will show up here.</p></Empty>}</Card>
          {out.length > 0 && <Card><h2 className="mb-2 text-2xl">Results are out</h2><ul className="divide-y-2 divide-line">{out.map((e) => <Row key={e.id} e={e} />)}</ul></Card>}
        </div>
        <div className="space-y-5">
          {data.org.gamification && <Card><div className="flex items-baseline justify-between"><h2 className="text-2xl">Level {me.level}</h2><span className="tnum text-soft">{me.xp} / {me.to} XP</span></div><Bar className="mt-2" tone="bg-marigold" value={me.progress * 100} label="Progress to next level" />
            <ul className="mt-4 space-y-1">{missions.map((m) => { const done = got(m.kind); return <li key={m.kind}><Link to={m.to} className="flex items-center gap-3 rounded-xl py-1.5 hover:bg-well"><span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2", done ? "border-[#167a44] bg-[#167a44] text-white" : "border-line")}>{done && <Check size={17} strokeWidth={3.5} />}</span><span className={cn("flex-1 leading-tight", done && "text-soft")}>{m.text}</span><span className="tnum font-display font-semibold text-soft">{XP[m.kind].xp}</span></Link></li>; })}</ul></Card>}
          {!!news.data?.length && <Card><h2 className="mb-3 flex items-center gap-2 text-2xl"><Megaphone size={22} />Notices</h2><ul className="space-y-4">{news.data.slice(0, 5).map((n) => <li key={n.id}><h3 className="text-lg leading-snug">{n.title}</h3>{n.body && <p className="whitespace-pre-line leading-snug">{n.body}</p>}<p className="text-[15px] text-soft">{n.author}, {fromNow(n.created_at)}</p></li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
export function Row({ e, to }: { e: ElectionListItem; to?: string }) {
  const t = e.eligible ? (e.turnout / e.eligible) * 100 : 0;
  return (
    <li><Link to={to ?? `/app/elections/${e.id}`} className="-mx-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-3.5 hover:bg-well"><span className="min-w-[60%] flex-1"><span className="block font-display text-xl font-bold leading-tight">{e.title}</span><span className="text-soft">{e.phase === "voting" ? `${Math.round(t)}% have voted${e.closes_at ? `, closes ${fromNow(e.closes_at)}` : ""}` : e.phase === "published" ? `${Math.round(t)}% turnout` : e.positions.map((p) => p.title).join(", ")}</span></span>{e.voted && e.phase === "voting" && <span className="flex items-center gap-1 font-semibold text-leaf"><Check size={18} strokeWidth={3} />You voted</span>}<PhaseBadge phase={e.phase} /></Link></li>
  );
}
