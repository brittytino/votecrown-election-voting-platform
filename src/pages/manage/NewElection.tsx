import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { METHOD_INFO } from "@shared/types";
import { TEMPLATES } from "@shared/templates";
import { useAct, useAppState } from "@/lib/api";
import { Pawn } from "@/art/Pawn";
import { Area, Button, Header, Input, Modal } from "@/ui";
import { plural } from "@/lib/utils";

const COLORS = ["marigold", "sky", "tomato", "leaf", "rose", "teal", "sand", "ink"] as const;
export default function NewElection() {
  const { data } = useAppState();
  const [id, setId] = useState<string | null>(null), [title, setTitle] = useState(""), [description, setDescription] = useState("");
  const { act, busy } = useAct();
  const nav = useNavigate();
  const kind = data!.org.kind;
  const list = [...TEMPLATES].sort((a, b) => Number(a.id === "blank") - Number(b.id === "blank") || Number(b.for.includes(kind)) - Number(a.for.includes(kind)));
  const t = TEMPLATES.find((x) => x.id === id);
  return (
    <>
      <Header back={{ to: "/manage", label: "Control room" }} title="What are you choosing?" sub="Start from a template. You can change every part of it before voting opens." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((x, i) => <button key={x.id} onClick={() => { setId(x.id); setTitle(x.id === "blank" ? "" : x.name); }} className="key !flex !items-start !justify-start gap-4 border-2 border-line bg-panel p-5 text-left"><Pawn pawn={{ color: COLORS[i % COLORS.length], face: (["smile", "grin", "wink"] as const)[i % 3], hat: x.mascot }} className="h-24 shrink-0" /><span className="min-w-0"><span className="block text-xl leading-tight">{x.name}</span><span className="mt-1 block font-sans text-base font-normal leading-snug text-soft">{x.blurb}</span></span></button>)}</div>
      <Modal open={!!t} onClose={() => setId(null)} title={t?.name ?? ""}>{t && <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await act("POST", "/elections", { template: t.id, title, description }, "Election created"); if (r) nav(`/manage/elections/${r.id}`); }}>
        <ul className="rounded-2xl bg-well px-4 py-3">{t.positions.map((p) => <li key={p.title} className="flex justify-between gap-3 py-0.5"><strong>{p.title}</strong><span className="text-right text-soft">{METHOD_INFO[p.method ?? "plurality"].label}{(p.seats ?? 1) > 1 && `, ${plural(p.seats!, "seat")}`}</span></li>)}</ul>
        <Input label="Election title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Class representatives 2027" /><Area label="Description (optional)" value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} /><Button type="submit" className="w-full" size="lg" disabled={busy}>Create as a draft</Button></form>}</Modal>
    </>
  );
}
