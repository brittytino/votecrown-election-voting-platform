import { lazy, Suspense, type ComponentProps } from "react";
import { Tally } from "@/art/Tally";

const load = () => import("./scenes");
const P = lazy(() => load().then((m) => ({ default: m.PodiumScene })));
const C = lazy(() => load().then((m) => ({ default: m.CastScene })));
const W = lazy(() => load().then((m) => ({ default: m.PawnScene })));
const wait = (c?: string) => <div className={c}><div className="flex h-full items-center justify-center"><Tally className="h-24 opacity-40" /></div></div>;
export type { Standing } from "./scenes";
export const PodiumScene = (p: ComponentProps<typeof P>) => <Suspense fallback={wait(p.className)}><P {...p} /></Suspense>;
export const CastScene = (p: ComponentProps<typeof C>) => <Suspense fallback={wait(p.className)}><C {...p} /></Suspense>;
export const PawnScene = (p: ComponentProps<typeof W>) => <Suspense fallback={wait(p.className)}><W {...p} /></Suspense>;
