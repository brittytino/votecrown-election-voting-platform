import { useSyncExternalStore } from "react";
import { METHOD_INFO, type Choice, type Method } from "@shared/types";
import { tally } from "@shared/tally";

export const CREW = [
  { id: "a", name: "Tino", color: "#f0432e" },
  { id: "b", name: "Allan", color: "#2b59ff" },
  { id: "c", name: "Axel", color: "#0fa368" },
  { id: "d", name: "Rakshith", color: "#f25aa3" },
  { id: "e", name: "Sharley", color: "#2c2874" },
];

/** Three things to do on the page. Finishing them crowns the pawn at the end. */
export const MOVES = ["cast", "count", "crack"] as const;
export type Move = (typeof MOVES)[number];
interface State { done: Move[]; pick: string | null; receipt: string; winners: string[]; method: Method; forged: boolean }
const START: State = { done: [], pick: null, receipt: "", winners: [], method: "plurality", forged: false };
const KEY = "votecrown-moves";
let state = START;
const subs = new Set<() => void>();
export const get = () => state;
export const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  // Kept in this browser only. Nothing is sent anywhere.
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  subs.forEach((f) => f());
};
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => START);
export const finish = (m: Move) => { if (!state.done.includes(m)) set({ done: [...state.done, m] }); };
/** Runs after hydration, so the prerendered page matches the first render. */
export const restore = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (s && Array.isArray(s.done) && Array.isArray(s.winners)) set({ done: s.done, winners: s.winners, pick: s.pick ?? null, receipt: String(s.receipt ?? "") });
  } catch { /* start fresh */ }
};

// 55 ballots on which every method below elects someone different (rankings from Joseph Malkevitch's well-known example).
// `rate` follows each ranking, and people approve of anyone they rate 4 or 5.
const GROUPS: { n: number; rank: string; rate: Record<string, number> }[] = [
  { n: 18, rank: "adecb", rate: { a: 5, d: 3, e: 2, c: 1, b: 0 } },
  { n: 12, rank: "bedca", rate: { b: 5, e: 4, d: 1, c: 0, a: 0 } },
  { n: 10, rank: "cbeda", rate: { c: 5, b: 4, e: 3, d: 1, a: 0 } },
  { n: 9, rank: "dceba", rate: { d: 5, c: 4, e: 3, b: 1, a: 0 } },
  { n: 4, rank: "ebdca", rate: { e: 5, b: 4, d: 2, c: 1, a: 0 } },
  { n: 2, rank: "ecdba", rate: { e: 5, c: 4, d: 2, b: 1, a: 0 } },
];
export const LAB = (["plurality", "ranked", "approval", "borda", "score"] as Method[]).map((id) => ({ id, label: METHOD_INFO[id].label }));
export const WHY: Record<string, string> = {
  plurality: "Tino has the biggest group of fans, but 37 of 55 people ranked Tino last.",
  ranked: "The last placed drop out one by one, and enough of their votes land on Axel.",
  approval: "Allan is a first or close second choice for more people than anyone else.",
  borda: "Every rank earns points, and nobody ranked Rakshith last.",
  score: "Only 6 people put Sharley first, but nobody put Sharley last.",
};
function count(m: Method) {
  const choices: Choice[] = GROUPS.flatMap((g) => Array.from({ length: g.n }, () => (m === "plurality" ? { picks: [g.rank[0]] } : m === "approval" ? { picks: CREW.map((c) => c.id).filter((c) => g.rate[c] >= 4) } : m === "score" ? { scores: g.rate } : { ranking: [...g.rank] })));
  const r = tally({ method: m, seats: 1, config: { scoreMax: 5 }, candidates: CREW.map((c) => c.id), choices });
  const last = r.rounds?.[r.rounds.length - 1]?.counts, raw = CREW.map((c) => { const x = r.rows.find((k) => k.id === c.id)!; return m === "ranked" ? last?.[c.id] ?? 0 : x.share; }), max = Math.max(...raw);
  return { winner: r.winners[0], heights: raw.map((x) => x / max), labels: CREW.map((c) => { const x = r.rows.find((k) => k.id === c.id)!; return m === "ranked" ? (last?.[c.id] === undefined ? "out" : `${last[c.id]} votes`) : m === "score" ? `${((x.share * 5) / 100).toFixed(2)} of 5` : m === "borda" ? `${x.votes} points` : `${x.votes} votes`; }) };
}
export const COUNTS = Object.fromEntries(LAB.map((m) => [m.id, count(m.id)])) as Record<string, ReturnType<typeof count>>;

/** Where the page is, written by the scroll handler and read by the 3D loop. `p` runs from 0 (first scene) to 4 (last). */
export const stage = { p: 0, mx: 0, my: 0, casts: 0 };
