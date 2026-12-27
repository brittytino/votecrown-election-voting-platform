import { Crown } from "lucide-react";
import { ORG_KINDS } from "@shared/types";
import { useApi, useAppState } from "@/lib/api";
import { Card, Empty, Header, Loading, Problem } from "@/ui";
import { cn } from "@/lib/utils";

export default function League() {
  const { data: s } = useAppState();
  const { data, error } = useApi<{ elections: string[]; groups: { name: string; eligible: number; voted: number; turnout: number }[] }>("/league", { every: 30_000 });
  if (error) return <Problem error={error} />;
  if (!data || !s) return <Loading />;
  return <><Header title="Turnout league" sub={`Which ${ORG_KINDS[s.org.kind].group.toLowerCase()} shows up? Counted across the last ${data.elections.length || ""} elections, by turnout only.`} />
    <Card>{data.groups.length ? <ol className="space-y-5">{data.groups.map((g, i) => <li key={g.name} className="flex items-center gap-4"><span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-2xl font-bold", i === 0 ? "bg-marigold text-[#17153b]" : "bg-well")}>{i === 0 ? <Crown size={28} aria-label="1" /> : i + 1}</span><div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-3"><span className="font-display text-xl font-bold leading-tight">{g.name}</span><span className="tnum shrink-0 font-display text-2xl font-bold">{Math.round(g.turnout)}%</span></div><div className="mt-1 h-5 rounded-r-[4px] bg-well" title={`${g.voted} of ${g.eligible} ballots`}><div className="h-full rounded-r-[4px] bg-blue" style={{ width: `${g.turnout}%` }} /></div></div></li>)}</ol> : <Empty title="The race hasn't started"><p>Scores appear after the first election opens. Groups with fewer than three voters stay hidden, to protect people's privacy.</p></Empty>}</Card></>;
}
