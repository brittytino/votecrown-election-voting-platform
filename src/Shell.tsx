import { ClipboardCheck, Gavel, Home, LayoutDashboard, LogOut, ScrollText, Settings, Trophy, Users, Vote } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { can, ROLE_INFO, type Perm } from "@shared/types";
import { api, queryClient, useAppState } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { Avatar, Bar } from "@/ui";
import { ThemeButton } from "@/ui/ThemeButton";
import { cn } from "@/lib/utils";

export const Brand = ({ name, logo }: { name: string; logo?: string | null }) => (
  <span className="flex min-w-0 items-center gap-2.5">{logo ? <img src={logo} alt="" className="h-10 w-10 rounded-xl object-cover" /> : <Tally className="h-11 shrink-0" />}<span className="line-clamp-2 font-display text-lg font-bold leading-tight">{name}</span></span>
);

const MAIN: { to: string; label: string; icon: typeof Home; need?: Perm; game?: boolean }[] = [
  { to: "/app", label: "Home", icon: Home }, { to: "/app/elections", label: "Elections", icon: Vote }, { to: "/app/league", label: "Turnout league", icon: Trophy, game: true }, { to: "/app/panel", label: "Interview panel", icon: ClipboardCheck, need: "evaluate" },
];
const STAFF: typeof MAIN = [
  { to: "/manage", label: "Control room", icon: LayoutDashboard, need: "monitor" }, { to: "/manage/people", label: "People", icon: Users, need: "peopleView" }, { to: "/manage/audit", label: "Audit log", icon: ScrollText, need: "audit" }, { to: "/manage/settings", label: "Settings", icon: Settings, need: "settings" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const { data } = useAppState();
  const nav = useNavigate();
  const me = data!.user!, org = data!.org;
  const show = (i: (typeof MAIN)[number]) => (!i.need || (can(me.role, i.need) && me.via !== "code")) && (!i.game || org.gamification);
  const main = MAIN.filter(show), staff = STAFF.filter(show);
  const out = async () => { await api("POST", "/auth/logout").catch(() => {}); queryClient.clear(); nav("/"); };
  const item = (i: (typeof MAIN)[number], small = false) => (
    <NavLink key={i.to} to={i.to} end={i.to === "/app" || i.to === "/manage"} className={({ isActive }) => cn("flex items-center font-display font-semibold", small ? "min-w-[68px] shrink-0 flex-col gap-0.5 rounded-xl px-2 py-1.5 text-[13px] leading-tight" : "gap-3 rounded-xl px-3 py-2 text-[17px]", isActive ? "bg-marigold text-[#17153b]" : "text-soft hover:bg-well hover:text-ink")}><i.icon size={small ? 22 : 21} strokeWidth={2.3} />{small ? i.label.split(" ").pop()!.replace(/^./, (c) => c.toUpperCase()) : i.label}</NavLink>
  );
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <aside className="no-print sticky top-0 hidden h-screen flex-col gap-1 overflow-y-auto border-r-2 border-line bg-panel p-4 lg:flex">
        <Link to="/app" className="mb-5 rounded-xl"><Brand name={org.name} logo={org.logo} /></Link>
        <nav className="flex flex-col gap-1" aria-label="Main">{main.map((i) => item(i))}</nav>
        {staff.length > 0 && <><div className="mb-1 mt-5 flex items-center gap-2 px-3 text-[15px] font-semibold text-soft"><Gavel size={16} />Run elections</div><nav className="flex flex-col gap-1" aria-label="Staff">{staff.map((i) => item(i))}</nav></>}
        <div className="mt-auto pt-6">
          <Link to="/app/profile" className="flex items-center gap-3 rounded-2xl p-2 hover:bg-well"><Avatar pawn={me.pawn} name={me.name} /><span className="min-w-0 flex-1"><span className="block truncate font-display font-bold leading-tight">{me.name}</span><span className="block truncate text-[15px] text-soft">{org.gamification ? `Level ${me.level}` : ROLE_INFO[me.role].label}</span>{org.gamification && <Bar className="mt-1 h-2.5" tone="bg-marigold" value={me.progress * 100} label="Progress to next level" />}</span></Link>
          <div className="mt-2 flex items-center justify-between"><button onClick={out} className="flex items-center gap-2 rounded-xl px-3 py-2 font-semibold text-soft hover:bg-well hover:text-ink"><LogOut size={18} />Sign out</button><ThemeButton /></div>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="no-print flex items-center justify-between gap-3 border-b-2 border-line bg-panel px-4 py-2 lg:hidden"><Link to="/app" className="min-w-0"><Brand name={org.name} logo={org.logo} /></Link><span className="flex shrink-0 items-center"><ThemeButton /><button onClick={out} className="p-2.5 text-soft" aria-label="Sign out"><LogOut size={20} /></button><Link to="/app/profile" aria-label="Your profile"><Avatar pawn={me.pawn} name={me.name} className="h-10 w-10" /></Link></span></div>
        <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-6 sm:px-8 sm:pt-9 lg:pb-16">{children}</main>
      </div>
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-20 flex gap-1 overflow-x-auto border-t-2 border-line bg-panel px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-1.5 lg:hidden"><span className="mx-auto flex gap-1">{[...main, ...staff].map((i) => item(i, true))}</span></nav>
    </div>
  );
}
