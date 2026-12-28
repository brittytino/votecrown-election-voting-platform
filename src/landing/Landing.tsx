import { ArrowRight, Check, Copy, Github, RotateCcw } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { PRODUCT, ROLE_INFO, ROLES } from "@shared/types";
import { reducedMotion } from "@/lib/utils";
import { seal } from "./seal";
import { COUNTS, CREW, finish, get, LAB, MOVES, restore, set, stage, useStore, WHY } from "./store";

const World = lazy(() => import("./World"));
const REPO = __REPO__;
const SKY = ["#2334e0", "#ff5a3d", "#e9ecfa", "#0d0b2b", "#2334e0"].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const DARK_TEXT = [false, true, true, false, false];

/** Turns scrolling into scene progress, sky colour and parallax. Nothing here re-renders React. */
function useStage() {
  const [active, setActive] = useState(true);
  useEffect(() => {
    const site = document.querySelector<HTMLElement>(".site")!, sky = document.querySelector<HTMLElement>(".sky")!, scenes = [...document.querySelectorAll<HTMLElement>(".scene")], sheet = document.querySelector<HTMLElement>(".sheet")!;
    const drift = [...document.querySelectorAll<HTMLElement>("[data-drift]")], unfold = [...document.querySelectorAll<HTMLElement>("[data-unfold]")], calm = reducedMotion();
    let queued = 0;
    const run = () => {
      queued = 0;
      const vh = window.innerHeight;
      let p = 0;
      scenes.slice(1).forEach((s) => { p += Math.min(1, Math.max(0, (vh * 0.85 - s.getBoundingClientRect().top) / (vh * 0.75))); });
      stage.p = p;
      const k = Math.min(3, Math.floor(p)), f = Math.min(1, Math.max(0, (p - k - 0.2) / 0.6));
      sky.style.background = `rgb(${SKY[k].map((c, i) => Math.round(c + (SKY[k + 1][i] - c) * f)).join(" ")})`;
      const r = sheet.getBoundingClientRect(), under = r.top < 40 && r.bottom > 40;
      site.dataset.tone = under || DARK_TEXT[Math.round(p)] ? "ink" : "white";
      site.toggleAttribute("data-sheet", under);
      setActive(!(r.top <= 0 && r.bottom >= vh));
      if (calm) return;
      for (const el of drift) { const b = el.parentElement!.getBoundingClientRect(); if (b.bottom > -vh && b.top < vh * 2) el.style.transform = `translate3d(${(b.top / vh - 0.5) * Number(el.dataset.drift)}vw,0,0)`; }
      for (const el of unfold) { const b = el.parentElement!.getBoundingClientRect(), q = Math.min(1, Math.max(0, (b.top - vh * 0.15) / (vh * 0.85))); el.style.transform = `perspective(1400px) rotateX(${q * 38}deg) scale(${1 - q * 0.16}) translateY(${q * 60}px)`; }
    };
    const ask = () => { if (!queued) queued = requestAnimationFrame(run); };
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; stage.mx = (e.clientX / window.innerWidth) * 2 - 1; stage.my = (e.clientY / window.innerHeight) * 2 - 1; };
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.2 });
    document.querySelectorAll(".rise, .fade").forEach((e) => io.observe(e));
    run();
    window.addEventListener("scroll", ask, { passive: true }); window.addEventListener("resize", ask); window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(queued); io.disconnect(); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); window.removeEventListener("pointermove", move); };
  }, []);
  return active;
}

const can3D = () => { try { const c = document.createElement("canvas"); return !!c.getContext("webgl2") && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData; } catch { return false; } };
/** The text and colours paint first. The 3D loads once the browser is idle, and never for visitors saving data. */
function Backdrop({ active }: { active: boolean }) {
  const [go, setGo] = useState(false), [on, setOn] = useState(false);
  useEffect(() => {
    if (!can3D()) return;
    const f = () => setGo(true), w = window as Window & { requestIdleCallback?: typeof requestIdleCallback };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(f, { timeout: 800 }); return () => cancelIdleCallback(id); }
    const id = setTimeout(f, 250);
    return () => clearTimeout(id);
  }, []);
  return <><div className="sky" /><div className={`world${on ? " on" : ""}`} aria-hidden>{go && <Suspense fallback={null}><World active={active} onReady={() => setOn(true)} /></Suspense>}</div></>;
}

const Rise = ({ children }: { children: string }) => <h2 className="rise" aria-label={children}>{children.split(" ").map((w, i) => <span key={i} aria-hidden style={{ ["--i" as string]: i, marginRight: ".24em" }}><span>{w}</span></span>)}</h2>;
const Scene = ({ id, side = "", className = "", children }: { id: string; side?: string; className?: string; children: ReactNode }) => <section id={id} className={`scene ${className}`}><div className={`hold ${side}`}><div>{children}</div></div></section>;

const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b, i) => (i && i % 4 === 0 ? "-" : "") + ABC[b % ABC.length]).join("");

function Cast() {
  const { pick, receipt } = useStore();
  const vote = (id: string) => { if (get().pick) return; set({ pick: id, receipt: code() }); stage.casts++; finish("cast"); };
  const again = () => set({ pick: null, receipt: "" });
  return (
    <Scene id="cast" side="right">
      <Rise>Everyone sees that you voted. No one sees how.</Rise>
      <div className="fade"><p className="lead mt-6">Your name goes on one list and your ballot goes in the box. Nothing joins the two. Drop one in.</p>
        <div className="mt-7 flex min-h-[116px] flex-col justify-center" aria-live="polite">{pick
          ? <p className="lead"><strong>It's in.</strong> Your receipt is <strong className="tnum whitespace-nowrap">{receipt}</strong>. It proves your ballot was counted, and says nothing about who you chose. <button type="button" onClick={again} className="font-bold underline underline-offset-4">Start over</button></p>
          : <div className="flex flex-wrap gap-2.5" role="group" aria-label="Cast a vote">{CREW.map((c) => <button key={c.id} type="button" onClick={() => vote(c.id)} className="pill bg-white max-sm:!min-h-[46px] max-sm:!px-4"><i className="h-3.5 w-3.5 rounded-full" style={{ background: c.color }} />{c.name}</button>)}</div>}</div></div>
    </Scene>
  );
}
function Count() {
  const { method, winners } = useStore(), r = COUNTS[method];
  const choose = (m: typeof method) => {
    const seen = [...new Set([...winners, r.winner, COUNTS[m].winner])];
    set({ method: m, winners: seen });
    if (seen.length === CREW.length) finish("count");
  };
  return (
    <Scene id="count">
      <Rise>Same ballots. Five winners.</Rise>
      <div className="fade"><p className="lead mt-5">The way you count decides who leads. Switch it and watch the crown move. {winners.length === CREW.length ? "You've crowned all five." : `Can you crown all five? ${winners.length > 0 ? `${winners.length} so far.` : ""}`}</p>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Counting method">{LAB.map((m) => <button key={m.id} type="button" aria-pressed={m.id === method} onClick={() => choose(m.id)} className="pill line !min-h-[44px] !px-[1.05em] max-sm:text-[15px]">{m.label}</button>)}</div>
        <div className="mt-5 grid max-w-xl grid-cols-5 gap-2 sm:mt-6 sm:grid-cols-1" aria-live="polite">{CREW.map((c, i) => <div key={c.id} className="min-w-0 font-bold leading-tight max-sm:text-[14px] sm:grid sm:grid-cols-[7.6em_1fr_5.6em] sm:items-center sm:gap-3"><div>{c.name}<span className="max-sm:hidden">{c.id === r.winner && " wins"}</span></div><div className="tnum sm:order-3 sm:text-right">{r.labels[i]}</div><div className="bar mt-1 sm:mt-0"><i style={{ width: `${r.heights[i] * 100}%`, background: c.color }} /></div></div>)}<p className="col-span-full min-h-[2.8em] leading-snug">{WHY[method]}</p></div></div>
    </Scene>
  );
}
function Crack() {
  const { forged, pick, receipt } = useStore(), [a, setA] = useState(""), [b, setB] = useState("");
  useEffect(() => {
    let on = true;
    void Promise.all([seal(receipt, pick, false), seal(receipt, pick, true)]).then(([x, y]) => { if (on) { setA(x); setB(y); } });
    return () => { on = false; };
  }, [receipt, pick]);
  const show = (h: string) => (h ? h.slice(0, 32).replace(/(.{8})(?=.)/g, "$1 ") : "\u00a0");
  return (
    <Scene id="crack" side="right">
      <Rise>{forged ? "Caught." : "Now try to cheat."}</Rise>
      <div className="fade"><p className="lead mt-6" aria-live="polite">{forged ? `Someone changed ${receipt ? "your" : "one"} ballot, and the seal no longer matches. Anyone holding a receipt can find out.` : "When voting closes, every ballot is hashed together into one seal. Change a single vote and see what happens."}</p>
        <dl className="mt-6 space-y-2 font-mono text-[15px] sm:text-[17px]"><div><dt className="font-sans text-base font-bold" style={{ fontFamily: "inherit" }}>Sealed</dt><dd>{show(a)}</dd></div><div><dt className="text-base font-bold">Now</dt><dd style={{ color: forged ? "#ff9c8b" : "#7ff0b4" }}>{show(forged ? b : a)}</dd></div></dl>
        <div className="mt-7"><button type="button" className={`pill ${forged ? "line" : "full"}`} style={{ ["--flip" as string]: "#0d0b2b" }} onClick={() => { set({ forged: !forged }); if (!forged) finish("crack"); }}>{forged ? <><RotateCcw size={20} />Put it back</> : "Change one ballot"}</button></div></div>
    </Scene>
  );
}

const USES = [["Class reps", "Student councils", "House captains", "Faculty senates"], ["Club boards", "Team leads", "Union stewards", "Housing societies"]];
const TINT = ["#2334e0", "#100e32", "#f0432e", "#0b8a57"];
const Shot = ({ src, w, h, alt }: { src: string; w: number; h: number; alt: string }) => <div className="shot"><img src={`/shots/${src}.webp`} width={w} height={h} alt={alt} loading="lazy" decoding="async" /></div>;
function Sheet() {
  return (
    <div className="sheet">
      <section className="py-[14vh]" aria-label="Who it's for"><h2 className="sr-only">Built for any group that has to choose</h2>{USES.map((row, r) => <div key={r}><div className="band" data-drift={r ? 34 : -34} style={{ marginLeft: r ? "-38vw" : "-6vw" }}>{[...row, ...row].map((u, i) => <span key={i} aria-hidden={i > 3} style={{ color: TINT[(i + r) % 4] }}>{u}</span>)}</div></div>)}
        <p className="lead mx-auto mt-12 px-6 text-center">If a group has to choose, it fits: leaders, committees, awards, or a plain yes or no. Eleven templates get you started, and every part can change.</p></section>
      <section className="mx-auto max-w-[1300px] px-5 pb-[12vh] sm:px-10">
        <Rise>Results night deserves a big screen</Rise>
        <div className="mt-10"><div data-unfold style={{ transformOrigin: "50% 0" }}><Shot src="results" w={1600} h={981} alt="Results page with 3D pawns on a podium, confetti, and the winner wearing a garland" /></div></div>
        <div className="mt-[14vh] grid items-center gap-10 md:grid-cols-[.62fr_1fr] md:gap-20"><div className="fade mx-auto w-full max-w-[330px]"><Shot src="booth" w={640} h={1385} alt="The voting booth on a phone, with candidate symbols and large tick boxes" /></div><div className="fade"><h3 className="!text-[clamp(2rem,3.6vw,3.6rem)]">Two minutes on a phone</h3><p className="lead mt-5">Voters sign in, or scan the QR code on a printed slip. No phone? Put one tablet on a table and run it as a booth.</p><p className="lead mt-4">Voting, reading pitches and asking questions earn XP and hats, and teams race on turnout. Who you vote for never earns a thing.</p></div></div>
        <div className="mt-[14vh] grid items-center gap-10 md:grid-cols-[.7fr_1fr] md:gap-16"><div className="fade md:order-2"><Shot src="manage" w={1600} h={981} alt="The control room for an election, showing its stages and positions" /></div><div className="fade"><h3 className="!text-[clamp(2rem,3.6vw,3.6rem)]">Run it from one room</h3><p className="lead mt-5">Six stages from draft to declared. Once voting opens the rules lock, and every staff action lands in a log that can't be quietly edited.</p></div></div>
      </section>
      <section id="roles" className="scroll-mt-24 mx-auto max-w-[1300px] px-5 pb-[12vh] sm:px-10"><Rise>Six roles, clear lines</Rise><dl className="fade mt-10 border-b-2 border-[rgba(16,14,50,.12)]">{ROLES.map((r) => <div key={r} className="row"><dt><h3>{ROLE_INFO[r].label}</h3></dt><dd className="lead">{ROLE_INFO[r].blurb}</dd></div>)}</dl>
        <p className="mt-10 max-w-3xl">{PRODUCT} suits schools, clubs, societies and workplaces. It isn't meant for government elections, and whoever runs the server still has to be trusted with it. <a className="font-bold underline underline-offset-4" href={`${REPO}/blob/main/docs/SECURITY-MODEL.md`}>Read the security model</a></p></section>
    </div>
  );
}

function CopyBox({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <div className="flex items-start rounded-3xl bg-[#0d0b2b] text-white"><pre className="min-w-0 flex-1 overflow-x-auto p-5 font-mono text-[15px] leading-relaxed">{text}</pre><button type="button" className="m-2.5 shrink-0 rounded-full p-3 hover:bg-white/15" aria-label="Copy commands" onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }, () => {})}>{ok ? <Check size={20} /> : <Copy size={20} />}</button></div>;
}
const NAMES = { cast: "Cast a ballot", count: "Crown all five", crack: "Try to cheat" };
function Host() {
  const { done } = useStore(), left = MOVES.filter((m) => !done.includes(m));
  return (
    <Scene id="host" className="last">
      <Rise>{left.length ? "Your server. Your crown." : "Crowned. Now run a real one."}</Rise>
      <div className="fade"><p className="lead mt-6">Free and open source. One container, one database file, no outside services and no tracking.</p>
        <div className="mt-6 max-w-2xl"><CopyBox text={`git clone ${REPO}.git votecrown\ncd votecrown\ndocker compose up -d`} /></div>
        <p className="mt-4">Then open localhost:3000 and create the owner account. No Docker? <a className="font-bold underline underline-offset-4" href={`${REPO}#run-it`}>Use Node 22</a>.</p>
        <div className="mt-7 flex flex-wrap items-center gap-3"><a href={REPO} className="pill full"><Github size={20} />Get it on GitHub</a>{left.map((m) => <a key={m} href={`#${m}`} className="pill line">{NAMES[m]}</a>)}</div>
        {left.length > 0 && <p className="mt-4">The crown comes down when you've made {left.length === 3 ? "all three moves" : left.length === 2 ? "two more moves" : "one more move"}.</p>}</div>
    </Scene>
  );
}

function Nav() {
  const { done } = useStore(), next = MOVES.find((m) => !done.includes(m)) ?? "host";
  return (
    <header className="nav fixed inset-x-0 top-0 z-30"><div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-[clamp(20px,4.5vw,72px)]"><a href="#top" className="text-[1.35rem] font-extrabold tracking-tight" style={{ fontStretch: "118%" }}>{PRODUCT}</a>
      <nav className="flex items-center gap-2 sm:gap-4" aria-label="Page"><a href={`#${next}`} className="flex items-center gap-2 rounded-full px-3 py-2.5 font-semibold" aria-label={`${done.length} of 3 moves made. Go to the next one.`}>{MOVES.map((m) => <i key={m} className={`dot${done.includes(m) ? " on" : ""}`} />)}<span className="hidden sm:inline">{done.length} of 3 moves</span></a><a href={REPO} className="pill line !min-h-[44px] !px-4" aria-label={`${PRODUCT} on GitHub`}><Github size={20} /><span className="hidden sm:inline">GitHub</span></a></nav></div></header>
  );
}

export default function Landing() {
  const active = useStage(), once = useRef(false);
  useEffect(() => { if (!once.current) { once.current = true; restore(); } }, []);
  return (
    <div className="site" data-tone="white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3 focus:text-black">Skip to content</a>
      <Backdrop active={active} />
      <Nav />
      <main id="main">
        <Scene id="top" side="top" className="first">
          <h1 className="hero-title" aria-label="Anyone can wear the crown.">{["Anyone can", "wear the", "crown."].map((l, i) => <span key={l} aria-hidden style={{ ["--i" as string]: i }}>{l}</span>)}</h1>
          <div className="after"><p className="lead mt-7">{PRODUCT} is the open-source election platform you host yourself. Secret ballots, eight ways to count, and a results night people show up for.</p>
            <div className="mt-7 flex flex-wrap gap-3"><a href="#host" className="pill full">Host it free<ArrowRight size={20} /></a><a href="#cast" className="pill line">Cast a vote</a></div></div>
        </Scene>
        <Cast /><Count /><Crack />
        <Sheet />
        <Host />
      </main>
      <footer className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-3 px-5 py-8 sm:px-[clamp(20px,4.5vw,72px)]"><span>{PRODUCT} is free software under the MIT licence, made by <a className="underline" href="https://tinobritty.in">Tino Britty</a>.</span><span>No cookies, no trackers. Your moves stay in this browser.</span></footer>
    </div>
  );
}
