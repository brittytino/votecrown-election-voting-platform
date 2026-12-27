import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ORG_KINDS, type OrgKind } from "@shared/types";
import { api, queryClient, useAppState } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { Button, Input, Loading, Problem, Toggle } from "@/ui";
import { cn } from "@/lib/utils";

const Scene = ({ mood, title, sub, children, wide }: { mood: "wave" | "guard" | "cheer" | "happy"; title: string; sub?: ReactNode; children: ReactNode; wide?: boolean }) => (
  <main className="flex min-h-screen flex-col items-center px-4 py-10 sm:justify-center">
    <Tally mood={mood} className="relative z-10 -mb-2 h-32 sm:h-36" />
    <div className={cn("tile w-full p-6 sm:p-8", wide ? "max-w-2xl" : "max-w-md")}><h1 className="text-center text-3xl">{title}</h1>{sub && <p className="mb-6 mt-1 text-center text-soft">{sub}</p>}{children}</div>
  </main>
);
/** Form plumbing shared by every sign-in screen. */
function useSend() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const send = async (url: string, body: unknown, then: (r: any) => void) => {
    setBusy(true); setError("");
    try { const r = await api("POST", url, body); await queryClient.invalidateQueries({ queryKey: ["/state"] }); then(r); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, send, note: error && <p role="alert" className="rounded-xl bg-tomato/15 px-4 py-2.5 font-semibold text-tomato">{error}</p> };
}
const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

export function CodeForm({ onIn, big }: { onIn: (name: string) => void; big?: boolean }) {
  const [code, setCode] = useState("");
  const { busy, send, note } = useSend();
  const once = useRef(false);
  const go = (c: string) => send("/auth/code", { code: c }, (r) => onIn(r.name));
  useEffect(() => {
    // QR slips put the code after the #, which browsers never send to servers or logs.
    const m = window.location.hash.match(/code=([\w-]+)/);
    if (m && !once.current) { once.current = true; history.replaceState(null, "", window.location.pathname); setCode(m[1]); void go(m[1]); }
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void go(code); }}>
      <Input label="Voting code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-EFGH-JKMN" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={cn("text-center font-display font-bold tracking-widest", big ? "py-4 text-3xl" : "text-xl")} hint="It's on your voting slip. Capitals and dashes don't matter." />
      {note}<Button type="submit" size="lg" className="w-full" disabled={busy || code.length < 8}>{busy ? "Checking..." : "Continue"}</Button>
    </form>
  );
}

export function Login() {
  const { data, error, refetch } = useAppState();
  const nav = useNavigate(), loc = useLocation();
  const [mode, setMode] = useState<"password" | "code">(window.location.hash.includes("code=") || loc.search.includes("code") ? "code" : "password");
  const { busy, send, note } = useSend();
  const to = (loc.state as { from?: string } | null)?.from ?? "/app";
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Loading />;
  if (data.user) return <Navigate to={to} replace />;
  return (
    <Scene mood="wave" title={data.org.name} sub="Sign in to vote, stand or help run things.">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-well p-1" role="tablist">{(["password", "code"] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn("rounded-xl py-2 font-display font-semibold", mode === m ? "bg-panel text-ink ring-2 ring-line" : "text-soft")}>{m === "password" ? "Password" : "Voting code"}</button>)}</div>
      {mode === "code" ? <CodeForm onIn={() => nav(to)} /> : (
        <form className="space-y-4" onSubmit={(e) => send("/auth/login", values(e), () => nav(to))}>
          <Input label={`Email or ${ORG_KINDS[data.org.kind].idLabel.toLowerCase()}`} name="login" autoComplete="username" required />
          <Input label="Password" name="password" type="password" autoComplete="current-password" required />
          {note}<Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</Button>
        </form>
      )}
      <p className="mt-5 text-center text-soft">{data.org.registration === "approval" ? <>New here? <Link className="font-semibold text-blue-text underline" to="/register">Ask to join</Link></> : "Forgot your password? An admin can reset it."}</p>
    </Scene>
  );
}

export function Register() {
  const { data } = useAppState();
  const { busy, send, note } = useSend();
  const [done, setDone] = useState(false);
  if (!data) return <Loading />;
  const k = ORG_KINDS[data.org.kind];
  if (done) return <Scene mood="cheer" title="You're on the list" sub="An admin will check your details. Sign in once they've approved you."><Link to="/" className="block text-center font-semibold text-blue-text underline">Back to the front page</Link></Scene>;
  return (
    <Scene mood="wave" title={`Join ${data.org.name}`} sub="An admin approves each new account.">
      <form className="space-y-4" onSubmit={(e) => { const v = values(e); const attributes = Object.fromEntries(k.fields.filter((f) => v[`a_${f}`]).map((f) => [f, v[`a_${f}`]])); void send("/auth/register", { name: v.name, email: v.email, identifier: v.identifier || undefined, department: v.department, password: v.password, attributes }, () => setDone(true)); }}>
        <Input label="Full name" name="name" autoComplete="name" required /><Input label="Email" name="email" type="email" autoComplete="email" required /><Input label={k.idLabel} name="identifier" />
        <Input label={k.group} name="department" /><div className="grid grid-cols-2 gap-4">{k.fields.map((f) => <Input key={f} label={f[0].toUpperCase() + f.slice(1)} name={`a_${f}`} />)}</div>
        <Input label="Password" name="password" type="password" minLength={10} autoComplete="new-password" required hint="At least 10 characters." />
        {note}<Button type="submit" size="lg" className="w-full" disabled={busy}>Ask to join</Button>
      </form>
    </Scene>
  );
}

export function ChangePassword() {
  const { data } = useAppState();
  const nav = useNavigate();
  const { busy, send, note } = useSend();
  if (!data) return <Loading />;
  if (!data.user) return <Navigate to="/login" replace />;
  return (
    <Scene mood="guard" title="Choose a new password" sub={data.user.must_change ? "Your current one was temporary." : undefined}>
      <form className="mt-5 space-y-4" onSubmit={(e) => send("/auth/password", values(e), () => { toast.success("Password changed"); nav("/app"); })}>
        <Input label="Current password" name="current" type="password" autoComplete="current-password" required /><Input label="New password" name="next" type="password" minLength={10} autoComplete="new-password" required hint="At least 10 characters. A few random words work well." />
        {note}<Button type="submit" size="lg" className="w-full" disabled={busy}>Save password</Button>
      </form>
    </Scene>
  );
}

export function Setup() {
  const { data } = useAppState();
  const nav = useNavigate();
  const { busy, send, note } = useSend();
  const [kind, setKind] = useState<OrgKind>("institution"), [votes, setVotes] = useState(false);
  if (!data) return <Loading />;
  if (!data.setup) return <Navigate to="/" replace />;
  return (
    <Scene mood="cheer" title="Let's set up your polling station" sub="This takes a minute. You can change everything except the owner's email later." wide>
      <form className="space-y-6" onSubmit={(e) => send("/setup", { ...values(e), kind, can_vote: votes }, () => nav("/manage"))}>
        <fieldset><legend className="mb-2 font-semibold">Who's voting?</legend><div className="grid gap-3 sm:grid-cols-2">{(Object.keys(ORG_KINDS) as OrgKind[]).map((k) => <button type="button" key={k} data-on={kind === k} aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("key flex-col !items-start !gap-0 border-2 px-4 py-3 text-left", kind === k ? "border-blue bg-blue text-white [--key-edge:rgb(var(--blue-deep))]" : "border-line bg-panel")}><span className="text-lg">{ORG_KINDS[k].label}</span><span className={cn("font-sans text-[15px] font-normal leading-snug", kind === k ? "text-white/90" : "text-soft")}>{ORG_KINDS[k].blurb}</span></button>)}</div></fieldset>
        <Input label="Organisation name" name="org" required placeholder="Riverbank Community" />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Your name" name="name" autoComplete="name" required /><Input label="Your email" name="email" type="email" autoComplete="email" required /></div>
        <Input label="Password" name="password" type="password" minLength={10} autoComplete="new-password" required hint="At least 10 characters. You'll be the owner, with full control." />
        <Toggle label="I vote in elections too" hint="Leave this off if you only run them." checked={votes} onChange={setVotes} />
        {note}<Button type="submit" size="lg" className="w-full" disabled={busy}>Open the doors</Button>
      </form>
    </Scene>
  );
}
