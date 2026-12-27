import { Download } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { can, ORG_KINDS, ROLE_INFO, ROLES, type OrgKind } from "@shared/types";
import { shrinkImage, useAct, useAppState } from "@/lib/api";
import { Button, Card, Header, Input, Label, Select, Toggle, keyClass } from "@/ui";

export default function Settings() {
  const { data } = useAppState();
  const [f, setF] = useState(data!.org);
  const { act, busy } = useAct();
  const nav = useNavigate();
  const logo = async (file?: File) => { if (!file) return; try { const r = await act("POST", "/uploads", { data: await shrinkImage(file, 320) }); if (r) setF((x) => ({ ...x, logo: r.url })); } catch (e) { toast.error((e as Error).message); } };
  const legacy = async (file?: File) => { if (!file) return; let body; try { body = JSON.parse(await file.text()); } catch { return void toast.error("That isn't a JSON file."); } const r = await act("POST", "/import-legacy", body); if (r) { toast.success(`${r.candidates} candidates and ${r.ratings} scorecards brought over`); nav(`/manage/elections/${r.id}`); } };
  return (
    <>
      <Header title="Settings" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4"><h2 className="text-2xl">Your organisation</h2><Input label="Name" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /><Input label="Motto" value={f.motto} maxLength={160} onChange={(e) => setF({ ...f, motto: e.target.value })} hint="Shown on the front page." /><Select label="Type" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as OrgKind })} hint={`Sets the wording (${ORG_KINDS[f.kind].members}, ${ORG_KINDS[f.kind].idLabel.toLowerCase()}) and which templates come first.`}>{(Object.keys(ORG_KINDS) as OrgKind[]).map((k) => <option key={k} value={k}>{ORG_KINDS[k].label}</option>)}</Select><Label label="Logo"><div className="flex items-center gap-3">{f.logo && <img src={f.logo} alt="" className="h-14 w-14 rounded-xl object-cover" />}<input type="file" aria-label="Logo file" accept="image/png,image/jpeg,image/webp" className="min-w-0" onChange={(e) => logo(e.target.files?.[0])} />{f.logo && <button className="font-semibold text-tomato underline" onClick={() => setF({ ...f, logo: null })}>Remove</button>}</div></Label></Card>
        <Card><h2 className="mb-2 text-2xl">How it runs</h2><Toggle label="People can ask to join" hint="An admin approves each request." checked={f.registration === "approval"} onChange={(v) => setF({ ...f, registration: v ? "approval" : "off" })} /><Toggle label="Game layer" hint="XP, levels, badges and the turnout league. XP never depends on who someone votes for." checked={f.gamification} onChange={(gamification) => setF({ ...f, gamification })} /><Toggle label="List elections on the front page" hint="Only those with a public page." checked={f.publicPortal} onChange={(publicPortal) => setF({ ...f, publicPortal })} /></Card>
        <div className="lg:col-span-2"><Button size="lg" disabled={busy} onClick={() => act("PATCH", "/settings", f, "Settings saved")}>Save settings</Button></div>
        {can(data!.user!.role, "backup") && <Card><h2 className="mb-2 text-2xl">Backup</h2><p className="mb-4">Download the whole database. It holds ballots and password hashes, so store it somewhere safe. Pictures live in the uploads folder next to it on the server.</p><a className={keyClass({ tone: "plain" })} href="/api/backup"><Download size={19} />Download backup</a></Card>}
        <Card><h2 className="mb-2 text-2xl">Coming from the old dashboard?</h2><p className="mb-4">Upload the JSON file from its data export. Candidates and interview scores become a draft election. Old passwords aren't carried over, because that version stored them as plain text.</p><input type="file" aria-label="Old dashboard export" accept=".json,application/json" disabled={busy} onChange={(e) => legacy(e.target.files?.[0])} /></Card>
        <Card className="lg:col-span-2"><h2 className="mb-3 text-2xl">What each role can do</h2><dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{ROLES.map((r) => <div key={r}><dt className="font-display text-lg font-bold">{ROLE_INFO[r].label}</dt><dd className="leading-snug text-soft">{ROLE_INFO[r].blurb}</dd></div>)}</dl></Card>
      </div>
    </>
  );
}
