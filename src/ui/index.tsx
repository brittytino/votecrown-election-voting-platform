import * as D from "@radix-ui/react-dialog";
import { ChevronRight, X } from "lucide-react";
import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { PHASE_INFO, type Pawn as P, type Phase } from "@shared/types";
import { Pawn, PAWN_PAINT } from "@/art/Pawn";
import { Tally } from "@/art/Tally";
import { cn } from "@/lib/utils";
import { Button, keyClass, type KeyLook } from "./key";

export { Button, keyClass };
export const LinkButton = ({ to, tone, size, className, children }: KeyLook & { to: string; children: ReactNode }) => <Link to={to} className={keyClass({ tone, size, className })}>{children}</Link>;

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("tile p-5 sm:p-6", className)} {...p} />;
export const Label = ({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) => (
  <div className="min-w-0"><label htmlFor={htmlFor} className="mb-1 block font-semibold">{label}</label>{children}{hint && <p className="mt-1 text-[15px] leading-snug text-soft">{hint}</p>}</div>
);
type Extra = { label: string; hint?: ReactNode };
export const Input = ({ label, hint, className, ...p }: InputHTMLAttributes<HTMLInputElement> & Extra) => { const id = useId(); return <Label label={label} hint={hint} htmlFor={id}><input id={id} className={cn("field", className)} {...p} /></Label>; };
export const Area = ({ label, hint, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & Extra) => { const id = useId(); return <Label label={label} hint={hint} htmlFor={id}><textarea id={id} rows={4} className={cn("field", className)} {...p} /></Label>; };
export const Select = ({ label, hint, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & Extra) => { const id = useId(); return <Label label={label} hint={hint} htmlFor={id}><select id={id} className={cn("field", className)} {...p}>{children}</select></Label>; };
export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex items-start justify-between gap-4 py-2.5", disabled ? "opacity-60" : "cursor-pointer")}>
      <span><span className="block font-semibold leading-snug">{label}</span>{hint && <span className="block text-[15px] leading-snug text-soft">{hint}</span>}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative mt-0.5 h-8 w-14 shrink-0 rounded-full border-2 border-line bg-well transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-soft after:transition-transform peer-checked:border-blue peer-checked:bg-blue peer-checked:after:translate-x-6 peer-checked:after:bg-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-text" />
    </label>
  );
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="no-print -mx-4 mb-6 flex gap-1 overflow-x-auto border-b-2 border-line px-4 sm:mx-0 sm:px-0">
      {tabs.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={cn("-mb-0.5 whitespace-nowrap border-b-4 px-3.5 pb-2 pt-1.5 font-display text-[17px] font-semibold", value === t.id ? "border-marigold text-ink" : "border-transparent text-soft hover:text-ink")}>{t.label}{!!t.count && <span className="ml-1.5 rounded-full bg-tomato px-2 text-sm text-panel">{t.count}</span>}</button>)}
    </div>
  );
}
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 overflow-y-auto bg-[#17153b]/60 p-4 sm:py-12">
          <D.Content aria-describedby={undefined} className={cn("relative mx-auto w-full animate-pop rounded-3xl bg-panel p-5 sm:p-7", wide ? "max-w-3xl" : "max-w-lg")}>
            <div className="mb-4 flex items-start justify-between gap-4"><D.Title className="text-2xl">{title}</D.Title><D.Close className="rounded-lg p-1.5 text-soft hover:bg-well hover:text-ink" aria-label="Close"><X /></D.Close></div>
            {children}
          </D.Content>
        </D.Overlay>
      </D.Portal>
    </D.Root>
  );
}
export function Confirm({ open, onClose, title, body, action, danger, onYes, busy }: { open: boolean; onClose: () => void; title: string; body: ReactNode; action: string; danger?: boolean; onYes: () => void; busy?: boolean }) {
  return <Modal open={open} onClose={onClose} title={title}><div className="text-soft">{body}</div><div className="mt-6 flex flex-wrap justify-end gap-3"><Button tone="plain" onClick={onClose}>Go back</Button><Button tone={danger ? "danger" : "blue"} disabled={busy} onClick={onYes}>{action}</Button></div></Modal>;
}
const PHASE_TONE: Record<Phase, string> = { draft: "bg-well text-soft", nominations: "bg-[#ffd87a] text-[#17153b]", campaign: "bg-[#a6d6fb] text-[#17153b]", voting: "bg-[#167a44] text-white", closed: "bg-[#3d3a86] text-white", published: "bg-marigold text-[#17153b]", cancelled: "bg-well text-soft line-through" };
export const PhaseBadge = ({ phase }: { phase: Phase }) => <span className={cn("inline-flex w-fit items-center whitespace-nowrap rounded-lg px-2.5 py-0.5 font-display text-[15px] font-semibold", PHASE_TONE[phase])}>{PHASE_INFO[phase].label}</span>;
export const Bar = ({ value, className, tone = "bg-blue", label }: { value: number; className?: string; tone?: string; label: string }) => (
  <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} className={cn("h-4 overflow-hidden rounded-md bg-well ring-2 ring-inset ring-line", className)}><div className={cn("h-full rounded-r-[4px] transition-[width] duration-700", tone)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
);
export function Avatar({ pawn, photo, name, className }: { pawn: P; photo?: string | null; name: string; className?: string }) {
  return <span className={cn("inline-flex h-12 w-12 shrink-0 items-start justify-center overflow-hidden rounded-2xl", className)} style={{ background: PAWN_PAINT[pawn.color].light }}>{photo ? <img src={photo} alt={name} className="h-full w-full object-cover" /> : <Pawn pawn={pawn} className="h-[138%] shrink-0 translate-y-[3%]" />}</span>;
}
export const Empty = ({ mood = "sleep", title, children }: { mood?: "sleep" | "think" | "happy" | "guard" | "wave"; title: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center px-4 py-10 text-center"><Tally mood={mood} className="h-32" /><h3 className="mt-3 text-xl">{title}</h3><div className="mt-1 max-w-md text-soft">{children}</div></div>
);
export const Loading = () => <div className="flex justify-center py-20" role="status" aria-label="Loading"><Tally className="h-24" /></div>;
export const Problem = ({ error, retry }: { error: Error; retry?: () => void }) => <Empty mood="think" title="That didn't load"><p>{error.message}</p>{retry && <Button tone="plain" size="sm" className="mt-4" onClick={retry}>Try again</Button>}</Empty>;
export const Header = ({ title, sub, children, back }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; back?: { to: string; label: string } }) => (
  <header className="mb-6">{back && <Link to={back.to} className="no-print mb-2 inline-flex items-center gap-1 font-semibold text-blue-text hover:underline"><ChevronRight size={17} className="rotate-180" />{back.label}</Link>}
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div className="min-w-0"><h1 className="text-[2.1rem] sm:text-[2.6rem]">{title}</h1>{sub && <div className="mt-1 max-w-2xl text-lg leading-snug text-soft">{sub}</div>}</div><div className="flex flex-wrap items-center gap-3">{children}</div></div></header>
);
export function Countdown({ to }: { to: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return <span className="tnum">{d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m ${s % 60}s` : `${m}m ${s % 60}s`}</span>;
}
