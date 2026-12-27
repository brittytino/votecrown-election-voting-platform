import { BadgeCheck, Lock, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, queryClient, useAppState } from "@/lib/api";
import { Tally } from "@/art/Tally";
import { Button, Input } from "@/ui";
import { toast } from "sonner";

interface V { election: string; phase: string; fingerprint: string; intact: boolean; sealed: boolean; sealOk: boolean | null; root: string | null }
export default function Verify() {
  const { data: s } = useAppState();
  const [code, setCode] = useState(""), [v, setV] = useState<V | null>(null), [err, setErr] = useState("");
  const check = async () => {
    setErr(""); setV(null);
    try {
      const c = encodeURIComponent(code.trim());
      setV(await api<V>("GET", `/verify/${c}`));
      if (s?.user) { const { xp } = await api("POST", `/verify/${c}/claim`); if (xp) { toast(`+${xp} XP`, { description: "For checking the count yourself." }); void queryClient.invalidateQueries({ queryKey: ["/state"] }); } }
    } catch (e) { setErr((e as Error).message); }
  };
  const good = v && v.intact && v.sealOk !== false;
  return (
    <main className="mx-auto max-w-xl px-4 py-10"><Tally mood={v ? (good ? "cheer" : "think") : "guard"} className="mx-auto h-40" /><h1 className="mt-3 text-center text-4xl">Is my ballot in the box?</h1><p className="mb-6 mt-1 text-center text-lg text-soft">Enter the receipt you got after voting.</p>
      <form className="tile space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); void check(); }}><Input label="Receipt" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD-EFGH-JKMN-PQRS" autoComplete="off" spellCheck={false} className="text-center font-display text-2xl font-bold tracking-wider" />{err && <p role="alert" className="font-semibold text-tomato">{err}</p>}<Button type="submit" className="w-full" size="lg" disabled={code.length < 12}>Check it</Button></form>
      {v && <div className="tile mt-5 animate-pop p-6" role="status"><h2 className="flex items-center gap-2 text-2xl">{good ? <BadgeCheck className="shrink-0 text-leaf" /> : <TriangleAlert className="shrink-0 text-tomato" />}{good ? "Yes, it's there and unchanged" : "Something is wrong with this ballot"}</h2><p className="mt-2">{good ? `Your ballot in ${v.election} is stored exactly as you cast it.` : "The stored ballot doesn't match its fingerprint or the box's seal. Tell an election officer and an observer."}</p><p className="mt-3 flex gap-2 text-soft"><Lock size={19} className="mt-1 shrink-0" />{v.sealed ? "The box is sealed. Your ballot is covered by its seal." : "Voting is still open. Check again once it closes to see the seal."}</p><p className="mt-4 break-all text-[15px] text-soft">Fingerprint: <span className="font-mono text-sm">{v.fingerprint}</span></p></div>}
      <p className="mt-6 text-center"><Link to={s?.user ? "/app" : "/"} className="font-semibold text-blue-text underline">Back</Link></p></main>
  );
}
