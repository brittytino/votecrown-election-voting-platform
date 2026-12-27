import { Link } from "react-router-dom";
import type { Phase } from "@shared/types";
import { useApi, useAppState } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { LinkButton, Loading, PhaseBadge, Problem } from "@/ui";
import { ThemeButton } from "@/ui/ThemeButton";
import { fromNow } from "@/lib/utils";

export default function Portal() {
  const { data, error, refetch } = useAppState();
  const list = useApi<{ id: string; title: string; phase: Phase; opens_at: string | null; closes_at: string | null }[]>("/public/portal");
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Loading />;
  const open = list.data?.some((e) => e.phase === "voting");
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-6 sm:px-8">
      <div className="flex justify-end"><ThemeButton /></div>
      <div className="grid items-center gap-6 pb-10 md:grid-cols-[1.2fr_1fr]">
        <div className="text-center md:text-left">
          {data.org.logo && <img src={data.org.logo} alt="" className="mx-auto mb-4 h-20 w-20 rounded-2xl object-cover md:mx-0" />}
          <h1 className="text-5xl sm:text-6xl">{data.org.name}</h1>
          <p className="mt-3 text-xl text-soft">{data.org.motto || (open ? "Voting is open. Come and be counted." : "Elections live here.")}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-4 md:justify-start">{data.user ? <LinkButton to="/app" size="lg">Go to my dashboard</LinkButton> : <><LinkButton to="/login" size="lg">Sign in</LinkButton><LinkButton to="/login?code" size="lg" tone="marigold">Use a voting code</LinkButton></>}</div>
        </div>
        <Tally mood={open ? "wave" : "happy"} className="mx-auto h-64 sm:h-80" />
      </div>
      {!!list.data?.length && <section><h2 className="mb-3 text-2xl">On the noticeboard</h2><ul className="tile divide-y-2 divide-line">{list.data.map((e) => <li key={e.id}><Link to={`/live/${e.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-well"><span className="flex-1 font-display text-xl font-bold">{e.title}</span>{e.phase === "voting" && e.closes_at && <span className="text-soft">Closes {fromNow(e.closes_at)}</span>}<PhaseBadge phase={e.phase} /></Link></li>)}</ul></section>}
      <footer className="mt-12 flex flex-wrap justify-center gap-x-6 gap-y-2 pb-6 text-soft"><Link to="/verify" className="underline">Check a ballot receipt</Link><span>Runs on {data.product}, free and open source</span></footer>
    </main>
  );
}
