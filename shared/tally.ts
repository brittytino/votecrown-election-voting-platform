import { NOTA, type Choice, type Method, type PositionConfig, type TallyResult, type TallyRound, type TallyRow } from "./types";

export interface TallyInput {
  method: Method; seats: number; config: PositionConfig; candidates: string[];
  /** One entry per ballot. null means the voter skipped this position. */
  choices: (Choice | null)[];
  /** Panel average per candidate, 0-100. */
  panel?: Record<string, number | null>;
  /** Winners picked by an officer to settle a declared tie. */
  tiebreak?: string[] | null;
}

const EPS = 1e-6;
const same = (a: number, b: number) => Math.abs(a - b) < EPS;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Checks a ballot choice. Returns the clean choice, or throws with a message fit for the voter. */
export function validateChoice(method: Method, seats: number, config: PositionConfig, ids: string[], raw: unknown): Choice | null {
  if (raw === null || raw === undefined) return null;
  if (!isObj(raw)) throw new Error("That ballot is not readable.");
  const known = new Set(ids);
  const list = (v: unknown, nota: boolean) => {
    if (!Array.isArray(v)) throw new Error("That ballot is not readable.");
    const out = [...new Set(v)] as string[];
    if (out.length !== v.length) throw new Error("A candidate appears twice on this ballot.");
    for (const id of out) if (!known.has(id) && !(nota && id === NOTA)) throw new Error("This ballot names someone who is not standing.");
    return out;
  };
  const numbers = (v: unknown, max: number) => {
    if (!isObj(v)) throw new Error("That ballot is not readable.");
    const out: Record<string, number> = {};
    for (const [id, n] of Object.entries(v)) {
      if (!known.has(id)) throw new Error("This ballot names someone who is not standing.");
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > max) throw new Error(`Use whole numbers from 0 to ${max}.`);
      out[id] = n;
    }
    return out;
  };
  switch (method) {
    case "plurality":
    case "approval": {
      const picks = list(raw.picks, !!config.nota);
      if (!picks.length) return null;
      if (picks.includes(NOTA) && picks.length > 1) throw new Error("None of the above can't be combined with a candidate.");
      const max = method === "plurality" ? config.maxChoices ?? seats : ids.length;
      if (picks.length > max) throw new Error(`Pick at most ${max}.`);
      return { picks };
    }
    case "ranked":
    case "borda": {
      const ranking = list(raw.ranking, false);
      return ranking.length ? { ranking } : null;
    }
    case "score": {
      const scores = numbers(raw.scores, config.scoreMax ?? 5);
      return Object.keys(scores).length ? { scores } : null;
    }
    case "points": {
      const budget = config.budget ?? 10;
      const points = numbers(raw.points, budget);
      const total = Object.values(points).reduce((a, b) => a + b, 0);
      if (total > budget) throw new Error(`You have ${budget} points to spend.`);
      return total ? { points } : null;
    }
    case "yesno": {
      if (!isObj(raw.yesno)) throw new Error("That ballot is not readable.");
      const yesno: Record<string, "yes" | "no"> = {};
      for (const [id, v] of Object.entries(raw.yesno)) {
        if (!known.has(id)) throw new Error("This ballot names someone who is not standing.");
        if (v !== "yes" && v !== "no") throw new Error("Answer yes or no.");
        yesno[id] = v;
      }
      return Object.keys(yesno).length ? { yesno } : null;
    }
    case "panel":
      throw new Error("This position is decided by the panel, not by ballot.");
  }
}

/** Methods whose result is a 0-100 score, so a panel score can be blended in. */
export const canBlend = (m: Method) => !["ranked", "yesno", "panel"].includes(m);

export function tally(input: TallyInput): TallyResult {
  const { method, seats, config, candidates, choices, panel = {}, tiebreak } = input;
  const used = choices.filter((c): c is Choice => c !== null);
  const base = { method, ballots: choices.length, valid: used.length, abstained: choices.length - used.length, notaVotes: null, notaWon: false };
  if (method === "ranked") return { ...base, ...stv(candidates, used, seats, tiebreak) };

  const votes = Object.fromEntries(candidates.map((id) => [id, 0])) as Record<string, number>;
  const noes = { ...votes };
  const top = { ...votes }; // share numerator, already on a 0-1 scale per ballot
  let nota = 0;
  let pointsCast = 0;
  const n = candidates.length;

  for (const c of used) {
    if ("picks" in c) {
      for (const id of c.picks) {
        if (id === NOTA) nota++;
        else if (id in votes) { votes[id]++; top[id]++; }
      }
    } else if ("ranking" in c) {
      c.ranking.forEach((id, i) => {
        if (!(id in votes)) return;
        votes[id] += n - 1 - i;
        top[id] += n > 1 ? (n - 1 - i) / (n - 1) : 1;
      });
    } else if ("scores" in c) {
      for (const [id, s] of Object.entries(c.scores)) if (id in votes) { votes[id] += s; top[id] += s / (config.scoreMax ?? 5); }
    } else if ("points" in c) {
      for (const [id, s] of Object.entries(c.points)) if (id in votes) { votes[id] += s; pointsCast += s; }
    } else if ("yesno" in c) {
      for (const [id, v] of Object.entries(c.yesno)) if (id in votes) { if (v === "yes") votes[id]++; else noes[id]++; }
    }
  }

  const w = canBlend(method) ? Math.min(100, Math.max(0, config.panelWeight ?? 0)) / 100 : method === "panel" ? 1 : 0;
  const rows: TallyRow[] = candidates.map((id) => {
    let share = 0;
    if (method === "points") share = pointsCast ? (votes[id] / pointsCast) * 100 : 0;
    else if (method === "yesno") share = votes[id] + noes[id] ? (votes[id] / (votes[id] + noes[id])) * 100 : 0;
    else if (method !== "panel") share = used.length ? (top[id] / used.length) * 100 : 0;
    const p = panel[id] ?? null;
    return { id, votes: votes[id], share, panel: p, score: share * (1 - w) + (p ?? 0) * w, ...(method === "yesno" ? { no: noes[id] } : {}) };
  });
  rows.sort((a, b) => b.score - a.score || b.votes - a.votes);

  const notaVotes = config.nota && (method === "plurality" || method === "approval") ? nota : null;
  // NOTA wins a single seat outright when it beats every candidate on votes.
  const notaWon = notaVotes !== null && seats === 1 && nota > 0 && rows.every((r) => nota > r.votes);
  if (notaWon) return { ...base, rows, winners: [], tie: null, notaVotes, notaWon };

  const field = method === "yesno" ? rows.filter((r) => r.votes > (r.no ?? 0)) : rows.filter((r) => r.score > EPS);
  return { ...base, notaVotes, notaWon, rows, ...pickWinners(field.map((r) => [r.id, r.score]), seats, tiebreak) };
}

function pickWinners(sorted: [string, number][], seats: number, tiebreak?: string[] | null) {
  if (sorted.length <= seats) return { winners: sorted.map(([id]) => id), tie: null };
  const line = sorted[seats - 1][1];
  if (!same(line, sorted[seats][1])) return { winners: sorted.slice(0, seats).map(([id]) => id), tie: null };
  const clear = sorted.filter(([, s]) => s > line + EPS).map(([id]) => id);
  const tied = sorted.filter(([, s]) => same(s, line)).map(([id]) => id);
  return settle(clear, tied, seats - clear.length, tiebreak);
}

function settle(clear: string[], tied: string[], open: number, tiebreak?: string[] | null) {
  const chosen = tiebreak?.filter((id) => tied.includes(id)) ?? [];
  if (chosen.length === open) return { winners: [...clear, ...chosen], tie: null };
  return { winners: clear, tie: { ids: tied, seats: open } };
}

/**
 * Single transferable vote with a Droop quota and fractional (Gregory) surplus transfer.
 * With one seat this is instant-runoff voting.
 * Elimination ties look back at earlier rounds. If that can't separate them and the
 * choice would decide the last seat, a tie is declared for the officer to settle.
 */
function stv(candidates: string[], ballots: Choice[], seats: number, tiebreak?: string[] | null) {
  const papers = ballots.flatMap((b) => ("ranking" in b ? [{ prefs: b.ranking.filter((id) => candidates.includes(id)), weight: 1 }] : []));
  const total = papers.length;
  const quota = Math.floor(total / (seats + 1)) + 1;
  const standing = new Set(candidates);
  const winners: string[] = [];
  const rounds: TallyRound[] = [];
  const best: Record<string, number> = Object.fromEntries(candidates.map((id) => [id, 0]));
  let locked = 0; // votes kept by elected candidates
  let tie: TallyResult["tie"] = null;

  while (total && winners.length < seats && standing.size) {
    const counts: Record<string, number> = Object.fromEntries([...standing].map((id) => [id, 0]));
    const piles: Record<string, typeof papers> = Object.fromEntries([...standing].map((id) => [id, []]));
    for (const p of papers) {
      const next = p.prefs.find((id) => standing.has(id));
      if (next && p.weight > EPS) { counts[next] += p.weight; piles[next].push(p); }
    }
    const live = Object.values(counts).reduce((a, b) => a + b, 0);
    for (const id of standing) best[id] = counts[id];
    const round: TallyRound = { counts, elected: [], eliminated: [], exhausted: Math.max(0, total - live - locked) };
    rounds.push(round);

    const over = [...standing].filter((id) => counts[id] >= quota - EPS).sort((a, b) => counts[b] - counts[a]);
    if (over.length) {
      for (const id of over.slice(0, seats - winners.length)) {
        round.elected.push(id);
        winners.push(id);
        standing.delete(id);
        locked += quota;
        const keep = (counts[id] - quota) / counts[id];
        for (const p of piles[id]) p.weight *= Math.max(0, keep);
      }
      continue;
    }
    // Nobody can be caught: fill the remaining seats, but never with people nobody ranked.
    if (standing.size <= seats - winners.length) {
      const rest = [...standing].filter((id) => counts[id] > EPS).sort((a, b) => counts[b] - counts[a]);
      round.elected.push(...rest);
      winners.push(...rest);
      break;
    }
    const low = Math.min(...Object.values(counts));
    let last = [...standing].filter((id) => same(counts[id], low));
    // Candidates with no votes at all can go together.
    if (low < EPS && standing.size - last.length >= seats - winners.length) {
      last.forEach((id) => standing.delete(id));
      round.eliminated.push(...last);
      continue;
    }
    for (let r = rounds.length - 2; r >= 0 && last.length > 1; r--) {
      const prev = Math.min(...last.map((id) => rounds[r].counts[id] ?? 0));
      last = last.filter((id) => same(rounds[r].counts[id] ?? 0, prev));
    }
    if (last.length > 1) {
      const open = seats - winners.length;
      if (standing.size - last.length < open) {
        const clear = [...standing].filter((id) => !last.includes(id));
        const s = settle([...winners, ...clear], last, open - clear.length, tiebreak);
        round.elected.push(...s.winners.filter((id) => !winners.includes(id)));
        winners.splice(0, winners.length, ...s.winners);
        tie = s.tie;
        round.note = tie ? "Tied for the last seat." : "Tie settled by the election officer.";
        break;
      }
      // A mid-count tie: eliminate the group together if it cannot overtake the next candidate.
      const next = Math.min(...[...standing].filter((id) => !last.includes(id)).map((id) => counts[id]));
      if (last.reduce((a, id) => a + counts[id], 0) >= next - EPS) {
        last = [[...last].sort()[0]];
        round.note = "Tied for last in every round, so one was dropped by fixed lot (candidate ID order).";
      }
    }
    last.forEach((id) => standing.delete(id));
    round.eliminated.push(...last);
  }

  const first = rounds[0]?.counts ?? {};
  const place = (id: string) => (winners.includes(id) ? 1000 - winners.indexOf(id) : rounds.findIndex((r) => r.eliminated.includes(id)));
  const rows: TallyRow[] = candidates
    .map((id) => ({ id, votes: first[id] ?? 0, share: total ? (best[id] / total) * 100 : 0, panel: null, score: total ? (best[id] / total) * 100 : 0 }))
    .sort((a, b) => {
      const pa = place(a.id), pb = place(b.id);
      return (pb === -1 ? 999 : pb) - (pa === -1 ? 999 : pa) || b.score - a.score;
    });
  return { rows, winners, tie, quota, rounds };
}
