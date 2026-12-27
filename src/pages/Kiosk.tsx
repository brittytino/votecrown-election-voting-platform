import { useCallback, useEffect, useState } from "react";
import { api, queryClient, useApi, useAppState, type ElectionListItem } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { Button, Empty, Loading } from "@/ui";
import { CodeForm } from "./Auth";
import { Booth, ReceiptCard, type Receipt } from "./Booth";

/** One shared device in a polling booth. Each voter types a code, votes, and is signed out straight after. */
export default function Kiosk() {
  const { data: s } = useAppState();
  const [name, setName] = useState<string | null>(null), [ready, setReady] = useState(false);
  const reset = useCallback(async () => { await api("POST", "/auth/logout").catch(() => {}); queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "/state" }); setName(null); }, []);
  useEffect(() => { void reset().then(() => setReady(true)); }, [reset]);
  if (!s || !ready) return <Loading />;
  if (name) return <Session name={name} reset={reset} />;
  return <main className="flex min-h-screen flex-col items-center justify-center px-4 py-8"><Tally mood="wave" className="h-48" /><h1 className="mt-2 text-center text-5xl">Welcome to the booth</h1><p className="mb-6 mt-2 text-xl text-soft">{s.org.name}</p><div className="tile w-full max-w-lg p-7"><CodeForm big onIn={setName} /></div></main>;
}
function Session({ name, reset }: { name: string; reset: () => void }) {
  const { data } = useApi<ElectionListItem[]>("/elections");
  const [pick, setPick] = useState<string | null>(null), [r, setR] = useState<Receipt | null>(null), [left, setLeft] = useState(45);
  const todo = data?.filter((e) => e.needs_vote) ?? [];
  const id = pick ?? (todo.length === 1 ? todo[0].id : null);
  // Walked away? After three idle minutes the booth clears itself for the next person.
  useEffect(() => { let t = setTimeout(reset, 180_000); const bump = () => { clearTimeout(t); t = setTimeout(reset, 180_000); }; ["pointerdown", "keydown"].forEach((x) => window.addEventListener(x, bump)); return () => { clearTimeout(t); ["pointerdown", "keydown"].forEach((x) => window.removeEventListener(x, bump)); }; }, [reset]);
  useEffect(() => { if (!r) return; const t = setInterval(() => setLeft((n) => n - 1), 1000); return () => clearInterval(t); }, [r]);
  useEffect(() => { if (left <= 0) reset(); }, [left, reset]);
  if (r) return <ReceiptCard r={r}><Button size="lg" onClick={reset}>I've saved it, finish ({left})</Button></ReceiptCard>;
  if (!data) return <Loading />;
  if (id) return <Booth id={id} onDone={setR} onLeave={reset} />;
  return <main className="mx-auto max-w-xl px-4 py-16">{todo.length ? <><h1 className="mb-6 text-center text-4xl">Hello, {name.split(" ")[0]}. Pick an election.</h1><div className="space-y-4">{todo.map((e) => <Button key={e.id} tone="plain" size="lg" className="w-full" onClick={() => setPick(e.id)}>{e.title}</Button>)}</div></> : <Empty title={`Nothing to vote on, ${name.split(" ")[0]}`}><p>You've already voted, or nothing is open for you.</p></Empty>}<div className="mt-8 text-center"><Button tone="plain" onClick={reset}>Finish</Button></div></main>;
}
