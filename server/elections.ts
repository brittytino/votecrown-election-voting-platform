import { can, type Choice, type Criterion, type Method, type Phase, type PositionConfig, type Rule } from "../shared/types";
import { tally } from "../shared/tally";
import { XP } from "../shared/game";
import { audit, getOrg, now, sha256, type DB, type UserRow } from "./db";
import { fail } from "./auth";

const parse = <T,>(s: string | null, or: T): T => (s ? (JSON.parse(s) as T) : or);

export interface Election {
  id: string; title: string; description: string; template: string; phase: Phase; opens_at: string | null; closes_at: string | null;
  live_results: boolean; public_page: boolean; nomination: "open" | "staff"; qa: boolean; shuffle: boolean; quorum: number; voter_rules: Rule[];
  panel: boolean; criteria: Criterion[]; seal: Seal | null; parent_id: string | null; created_at: string;
}
export interface Seal { root: string; ballots: number; eligible: number; sealed_at: string }
export interface Position { id: string; election_id: string; title: string; description: string; seats: number; method: Method; config: PositionConfig; voter_rules: Rule[]; candidate_rules: Rule[]; sort: number; tiebreak: string[] | null }
export interface CandidateRow { id: string; position_id: string; user_id: string | null; name: string; tagline: string; manifesto: string; symbol: string; pawn: any; photo: string | null; status: "pending" | "approved" | "rejected" | "withdrawn"; reason: string; created_at: string }

const toElection = (r: any): Election => ({ ...r, live_results: !!r.live_results, public_page: !!r.public_page, qa: !!r.qa, shuffle: !!r.shuffle, panel: !!r.panel, voter_rules: parse(r.voter_rules, []), criteria: parse(r.criteria, []), seal: parse(r.seal, null) });
const toPosition = (r: any): Position => ({ ...r, config: parse(r.config, {}), voter_rules: parse(r.voter_rules, []), candidate_rules: parse(r.candidate_rules, []), tiebreak: parse(r.tiebreak, null) });
const toCandidate = (r: any): CandidateRow => ({ ...r, pawn: parse(r.pawn, null) });

export const getElection = (db: DB, id: string): Election => {
  syncPhases(db);
  const r = db.prepare("SELECT * FROM elections WHERE id = ?").get(id);
  return r ? toElection(r) : fail(404, "That election doesn't exist.");
};
export const listElections = (db: DB) => { syncPhases(db); return (db.prepare("SELECT * FROM elections ORDER BY created_at DESC").all() as any[]).map(toElection); };
export const getPositions = (db: DB, electionId: string) => (db.prepare("SELECT * FROM positions WHERE election_id = ? ORDER BY sort, title").all(electionId) as any[]).map(toPosition);
export const getPosition = (db: DB, id: string): Position => { const r = db.prepare("SELECT * FROM positions WHERE id = ?").get(id); return r ? toPosition(r) : fail(404, "That position doesn't exist."); };
export const getCandidate = (db: DB, id: string): CandidateRow => { const r = db.prepare("SELECT * FROM candidates WHERE id = ?").get(id); return r ? toCandidate(r) : fail(404, "That candidate doesn't exist."); };
export const getCandidates = (db: DB, electionId: string) =>
  (db.prepare("SELECT c.* FROM candidates c JOIN positions p ON p.id = c.position_id WHERE p.election_id = ? ORDER BY c.created_at").all(electionId) as any[]).map(toCandidate);

/** Every rule must match. A rule matches when the person's field is one of its values. */
export const matches = (u: Pick<UserRow, "department" | "attributes">, rules: Rule[]) => {
  if (!rules.length) return true;
  const attrs = parse<Record<string, string>>(u.attributes, {});
  return rules.every((r) => {
    const have = (r.field === "department" ? u.department : attrs[r.field] ?? "").trim().toLowerCase();
    return !r.values.length || r.values.some((v) => v.trim().toLowerCase() === have);
  });
};
export const isVoter = (u: UserRow, e: Pick<Election, "voter_rules">) => u.status === "active" && !!u.can_vote && matches(u, e.voter_rules);
export const eligibleVoters = (db: DB, e: Election) => (db.prepare("SELECT * FROM users WHERE status = 'active' AND can_vote = 1").all() as UserRow[]).filter((u) => matches(u, e.voter_rules));
export const hasVoted = (db: DB, electionId: string, userId: string) => !!db.prepare("SELECT 1 FROM participation WHERE election_id = ? AND user_id = ?").get(electionId, userId);
export const canSee = (u: UserRow, e: Election) => e.phase !== "draft" || can(u.role, "monitor");

export const ballotHash = (receipt: string, choices: string) => sha256(`${receipt}|${choices}`);
export function merkleRoot(hashes: string[]): string {
  if (!hashes.length) return sha256("empty");
  let level = [...hashes].sort();
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? sha256(level[i] + level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}
const currentHashes = (db: DB, id: string) => (db.prepare("SELECT receipt, choices FROM ballots WHERE election_id = ?").all(id) as { receipt: string; choices: string }[]).map((b) => ballotHash(b.receipt, b.choices));
export const checkSeal = (db: DB, e: Election) => {
  if (!e.seal) return null;
  const hashes = currentHashes(db, e.id);
  return { ok: hashes.length === e.seal.ballots && merkleRoot(hashes) === e.seal.root, hashes: hashes.sort() };
};

/** Why an election can't open yet, or null. */
export function openProblem(db: DB, e: Election): string | null {
  const positions = getPositions(db, e.id);
  if (!positions.length) return "Add at least one position first.";
  const approved = getCandidates(db, e.id).filter((c) => c.status === "approved");
  const empty = positions.find((p) => !approved.some((c) => c.position_id === p.id));
  if (empty) return `${empty.title} has no approved candidates.`;
  if (e.closes_at && e.closes_at <= now()) return "The closing time has already passed.";
  return null;
}

export function setPhase(db: DB, e: Election, to: Phase, actor: { id: string; name: string } | null) {
  db.transaction(() => {
    db.prepare("UPDATE elections SET phase = ? WHERE id = ?").run(to, e.id);
    if (to === "voting" && !e.opens_at) db.prepare("UPDATE elections SET opens_at = ? WHERE id = ?").run(now(), e.id);
    // Once voting is over the box is sealed: the root hash commits to every ballot in it.
    if (to === "closed") {
      const hashes = currentHashes(db, e.id);
      const seal: Seal = { root: merkleRoot(hashes), ballots: hashes.length, eligible: eligibleVoters(db, e).length, sealed_at: now() };
      db.prepare("UPDATE elections SET seal = ?, closes_at = ? WHERE id = ?").run(JSON.stringify(seal), e.closes_at && e.closes_at < now() ? e.closes_at : now(), e.id);
      audit(db, actor, "election.sealed", e.title, { root: seal.root, ballots: seal.ballots });
    }
    audit(db, actor, `election.${to}`, e.title, { from: e.phase });
  })();
}

/** Applies scheduled opening and closing times. Runs on a timer and before every read, so timing is exact. */
export function syncPhases(db: DB) {
  const t = now();
  for (const r of db.prepare("SELECT * FROM elections WHERE phase = 'voting' AND closes_at IS NOT NULL AND closes_at <= ?").all(t) as any[]) setPhase(db, toElection(r), "closed", null);
  for (const r of db.prepare("SELECT * FROM elections WHERE phase = 'campaign' AND opens_at IS NOT NULL AND opens_at <= ? AND (closes_at IS NULL OR closes_at > ?)").all(t, t) as any[]) {
    const e = toElection(r);
    if (!openProblem(db, e)) setPhase(db, e, "voting", null);
  }
}

export function panelAverages(db: DB, e: Election): Record<string, { score: number; reviews: number; byCriterion: Record<string, number> }> {
  const rows = db.prepare("SELECT v.candidate_id, v.scores FROM evaluations v JOIN candidates c ON c.id = v.candidate_id JOIN positions p ON p.id = c.position_id WHERE p.election_id = ?").all(e.id) as { candidate_id: string; scores: string }[];
  const out: ReturnType<typeof panelAverages> = {};
  for (const id of new Set(rows.map((r) => r.candidate_id))) {
    const mine = rows.filter((r) => r.candidate_id === id).map((r) => JSON.parse(r.scores) as Record<string, number>);
    const byCriterion: Record<string, number> = {};
    for (const c of e.criteria) {
      const vals = mine.map((s) => s[c.id]).filter((v) => typeof v === "number");
      if (vals.length) byCriterion[c.id] = vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    const avgs = Object.values(byCriterion);
    out[id] = { score: avgs.length ? (avgs.reduce((a, b) => a + b, 0) / avgs.length / 5) * 100 : 0, reviews: mine.length, byCriterion };
  }
  return out;
}

export function results(db: DB, e: Election) {
  const candidates = getCandidates(db, e.id).filter((c) => c.status === "approved");
  const ballots = (db.prepare("SELECT choices FROM ballots WHERE election_id = ?").all(e.id) as { choices: string }[]).map((b) => JSON.parse(b.choices) as Record<string, Choice | null>);
  const panel = panelAverages(db, e);
  const eligible = e.seal?.eligible ?? eligibleVoters(db, e).length;
  const turnout = eligible ? (ballots.length / eligible) * 100 : 0;
  return {
    ballots: ballots.length, eligible, turnout, quorum: e.quorum, quorumMet: turnout >= e.quorum, seal: e.seal,
    positions: getPositions(db, e.id).map((p) => {
      const mine = candidates.filter((c) => c.position_id === p.id);
      return {
        id: p.id, title: p.title, seats: p.seats, config: p.config, method: p.method, tiebreak: p.tiebreak,
        candidates: mine.map((c) => ({ id: c.id, name: c.name, tagline: c.tagline, symbol: c.symbol, pawn: c.pawn, photo: c.photo })),
        result: tally({ method: p.method, seats: p.seats, config: p.config, candidates: mine.map((c) => c.id), tiebreak: p.tiebreak,
          // Only ballots from people who could vote on this position carry its key.
          choices: p.method === "panel" ? [] : ballots.filter((b) => p.id in b).map((b) => b[p.id]),
          panel: Object.fromEntries(mine.map((c) => [c.id, panel[c.id]?.score ?? null])) }),
      };
    }),
  };
}

export const canSeeResults = (role: UserRow["role"], e: Election) => e.phase === "published" || (e.phase === "voting" && e.live_results) || (e.phase === "closed" && (e.live_results || can(role, "monitor")));

export function award(db: DB, userId: string, kind: keyof typeof XP, ref: string): number {
  if (!getOrg(db).gamification) return 0;
  const r = db.prepare("INSERT OR IGNORE INTO xp VALUES (?,?,?,?)").run(userId, kind, ref, XP[kind].xp);
  return r.changes ? XP[kind].xp : 0;
}
