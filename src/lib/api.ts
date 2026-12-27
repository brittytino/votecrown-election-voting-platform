import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Criterion, Method, OrgSettings, Pawn, Phase, PositionConfig, Role, Rule, TallyResult } from "@shared/types";
import type { BADGES } from "@shared/game";

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${url}`, { method, headers: { "x-votecrown": "1", ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Something went wrong. Try again.");
  return data as T;
}
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: (n, e) => n < 2 && !((e as ApiError).status >= 400 && (e as ApiError).status < 500), staleTime: 5000 } } });
export const useApi = <T,>(url: string | null, opts: { every?: number } = {}) => useQuery<T, ApiError>({ queryKey: [url], queryFn: () => api<T>("GET", url!), enabled: !!url, refetchInterval: opts.every });

/** Runs a change, refreshes everything on screen, and reports errors and XP. */
export function useAct() {
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: (f: { method: string; url: string; body?: unknown }) => api(f.method, f.url, f.body) });
  const act = async <T = any,>(method: string, url: string, body?: unknown, done?: string): Promise<T | null> => {
    try {
      const r = await m.mutateAsync({ method, url, body });
      if (done) toast.success(done);
      if (r?.xp) toast(`+${r.xp} XP`, { description: "Nice one. Your level bar just moved." });
      await qc.invalidateQueries();
      return r as T;
    } catch (e) { toast.error((e as Error).message); return null; }
  };
  return { act, busy: m.isPending };
}

export async function shrinkImage(file: File, max = 640): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("That file isn't a picture we can read."); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.86);
}

export interface Me { id: string; name: string; email: string | null; identifier: string | null; department: string; attributes: Record<string, string>; role: Role; pawn: Pawn; can_vote: boolean; must_change: boolean; via: "password" | "code"; xp: number; level: number; from: number; to: number; progress: number; badges: ((typeof BADGES)[number] & { have: number })[] }
export interface State { product: string; setup: boolean; org: OrgSettings; user: Me | null }
export interface Candidate { id: string; name: string; tagline: string; manifesto: string; symbol: string; pawn: Pawn; photo: string | null; status: "pending" | "approved" | "rejected" | "withdrawn"; reason: string; mine: boolean; user_id?: string | null; panel?: { score: number; reviews: number } | null }
export interface ElectionBase { id: string; title: string; description: string; phase: Phase; opens_at: string | null; closes_at: string | null; live_results: boolean; public_page: boolean; nomination: "open" | "staff"; qa: boolean; shuffle: boolean; quorum: number; voter_rules: Rule[]; panel: boolean; criteria: Criterion[]; seal: { root: string; ballots: number; eligible: number; sealed_at: string } | null; created_at: string }
export interface ElectionListItem extends ElectionBase { voter: boolean; voted: boolean; needs_vote: boolean; eligible: number; turnout: number; positions: { id: string; title: string; method: Method }[]; candidates: number }
export interface PositionFull { id: string; title: string; description: string; seats: number; method: Method; config: PositionConfig; voter_rules: Rule[]; candidate_rules: Rule[]; i_vote: boolean; i_can_stand: boolean; candidates: Candidate[] }
export interface ElectionFull extends ElectionBase { voted_count: number; eligible: number; can_see_results: boolean; open_problem: string | null; positions: PositionFull[]; me: { voter: boolean; voted: boolean; needs_vote: boolean; met: string[] } }
export type Face = Pick<Candidate, "id" | "name" | "tagline" | "symbol" | "pawn" | "photo">;
export interface Results { id?: string; title?: string; phase?: Phase; ballots: number; eligible: number; turnout: number; quorum: number; quorumMet: boolean; sealOk?: boolean | null; seal: ElectionBase["seal"]; byHour?: { h: string; n: number }[]; positions: { id: string; title: string; seats: number; method: Method; config: PositionConfig; candidates: Face[]; result: TallyResult }[] }
export interface Person { id: string; name: string; email: string | null; identifier: string | null; department: string; attributes: Record<string, string>; role: Role; status: "active" | "pending" | "disabled"; can_vote: boolean; pawn: Pawn; has_password: boolean; has_code: boolean }
export const useAppState = () => useApi<State>("/state");
