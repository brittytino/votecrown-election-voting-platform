import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { can, DEFAULT_CRITERIA, METHODS, NEXT_PHASES, NOTA, PAWN_COLORS, PAWN_FACES, PAWN_HATS, PHASES, SYMBOLS, defaultPawn, type PawnHat } from "../shared/types";
import { validateChoice } from "../shared/tally";
import { TEMPLATES } from "../shared/templates";
import type { Ctx } from "./app";
import { fail } from "./auth";
import { audit, now, normalCode, randomCode, uid, type UserRow } from "./db";
import {
  award, ballotHash, canSee, canSeeResults, checkSeal, eligibleVoters, getCandidate, getCandidates, getElection, getPosition, getPositions, hasVoted, isVoter, listElections, matches, openProblem,
  panelAverages, results, setPhase, type CandidateRow, type Election, type Position,
} from "./elections";
import { Name } from "./routes-account";

const Rules = z.array(z.object({ field: z.string().trim().min(1).max(40), values: z.array(z.string().trim().min(1).max(80)).max(100) })).max(10);
const When = z.string().datetime({ offset: true }).transform((s) => new Date(s).toISOString()).nullable();
const Picture = z.string().regex(/^\/uploads\/[\w-]+\.(png|jpg|webp)$/).nullable();
const PawnShape = z.object({ color: z.enum(PAWN_COLORS), face: z.enum(PAWN_FACES), hat: z.enum(Object.keys(PAWN_HATS) as [PawnHat, ...PawnHat[]]) });
const ElectionPatch = z.object({
  title: z.string().trim().min(3, "Give the election a title.").max(120), description: z.string().trim().max(4000), opens_at: When, closes_at: When,
  live_results: z.boolean(), public_page: z.boolean(), nomination: z.enum(["open", "staff"]), qa: z.boolean(), shuffle: z.boolean(), quorum: z.number().int().min(0).max(100),
  voter_rules: Rules, panel: z.boolean(),
  criteria: z.array(z.object({ id: z.string().min(1).max(60), label: z.string().trim().min(1).max(80) })).min(1, "Keep at least one criterion.").max(20),
}).partial();
const PositionShape = z.object({
  title: z.string().trim().min(2, "Name the position.").max(100), description: z.string().trim().max(1000).default(""), seats: z.number().int().min(1).max(50).default(1), method: z.enum(METHODS).default("plurality"),
  config: z.object({ maxChoices: z.number().int().min(1).max(50).optional(), scoreMax: z.number().int().min(2).max(10).optional(), budget: z.number().int().min(1).max(100).optional(), nota: z.boolean().optional(), panelWeight: z.number().int().min(0).max(90).optional() }).default({}),
  voter_rules: Rules.default([]), candidate_rules: Rules.default([]), sort: z.number().int().default(0),
});
const CandidateShape = z.object({ name: Name, tagline: z.string().trim().max(120), manifesto: z.string().trim().max(6000), symbol: z.enum(SYMBOLS), photo: Picture, pawn: PawnShape }).partial();

const BEFORE_VOTING = ["draft", "nominations", "campaign"];
const csvCell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (rows: unknown[][]) => "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

export function electionRoutes(app: FastifyInstance, { db, guard, throttle }: Ctx) {
  const editable = (e: Election) => { if (!BEFORE_VOTING.includes(e.phase)) fail(409, "Voting has started, so the ballot is locked."); };
  const visible = (u: UserRow, id: string) => { const e = getElection(db, id); return canSee(u, e) ? e : fail(404, "That election doesn't exist."); };
  const votedCount = (id: string) => (db.prepare("SELECT COUNT(*) n FROM participation WHERE election_id = ?").get(id) as { n: number }).n;
  const ballotPositions = (u: UserRow, e: Election) => getPositions(db, e.id).filter((p) => p.method !== "panel" && matches(u, p.voter_rules));

  const nextSymbol = (positionId: string) => {
    const used = new Set((db.prepare("SELECT symbol FROM candidates WHERE position_id = ?").all(positionId) as { symbol: string }[]).map((r) => r.symbol));
    return SYMBOLS.find((s) => !used.has(s)) ?? SYMBOLS[used.size % SYMBOLS.length];
  };
  const addCandidate = (p: Position, c: Partial<CandidateRow> & { name: string }, status: string) => {
    const id = uid();
    db.prepare("INSERT INTO candidates (id, position_id, user_id, name, tagline, manifesto, symbol, pawn, photo, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .run(id, p.id, c.user_id ?? null, c.name, c.tagline ?? "", c.manifesto ?? "", c.symbol ?? nextSymbol(p.id), JSON.stringify(c.pawn ?? defaultPawn(id)), c.photo ?? null, status, now());
    return id;
  };
  const insertPosition = (electionId: string, p: z.infer<typeof PositionShape>) => {
    if (p.method === "yesno" || p.method === "panel") p.config = {};
    const id = uid();
    db.prepare("INSERT INTO positions (id, election_id, title, description, seats, method, config, voter_rules, candidate_rules, sort) VALUES (?,?,?,?,?,?,?,?,?,?)")
      .run(id, electionId, p.title, p.description, p.seats, p.method, JSON.stringify(p.config), JSON.stringify(p.voter_rules), JSON.stringify(p.candidate_rules), p.sort);
    return id;
  };
  const patchElection = (id: string, patch: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(patch)) if (v !== undefined) db.prepare(`UPDATE elections SET ${k} = ? WHERE id = ?`).run(typeof v === "boolean" ? Number(v) : v !== null && typeof v === "object" ? JSON.stringify(v) : v, id);
  };

  app.get("/api/elections", async (req) => {
    const u = guard.user(req);
    return listElections(db).filter((e) => canSee(u, e)).map((e) => {
      const voter = isVoter(u, e), voted = hasVoted(db, e.id, u.id);
      return { ...e, criteria: undefined, voter, voted, needs_vote: e.phase === "voting" && voter && !voted && ballotPositions(u, e).length > 0,
        eligible: e.seal?.eligible ?? eligibleVoters(db, e).length, turnout: votedCount(e.id),
        positions: getPositions(db, e.id).map((p) => ({ id: p.id, title: p.title, method: p.method })), candidates: getCandidates(db, e.id).filter((c) => c.status === "approved").length };
    });
  });

  app.post("/api/elections", async (req) => {
    const u = guard.perm(req, "elections");
    const b = z.object({ template: z.string(), title: z.string().trim().min(3, "Give the election a title.").max(120), description: z.string().trim().max(4000).default("") }).parse(req.body);
    const t = TEMPLATES.find((x) => x.id === b.template) ?? fail(400, "Pick a template.");
    const id = uid();
    db.transaction(() => {
      db.prepare("INSERT INTO elections (id, title, description, template, nomination, panel, criteria, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run(id, b.title, b.description, t.id, t.nomination ?? "open", t.panel ? 1 : 0, JSON.stringify(DEFAULT_CRITERIA), u.id, now());
      t.positions.forEach((p, sort) => insertPosition(id, PositionShape.parse({ ...p, sort })));
      audit(db, u, "election.created", b.title, { template: t.id });
    })();
    return { id };
  });

  app.get<{ Params: { id: string } }>("/api/elections/:id", async (req) => {
    const u = guard.user(req);
    const e = visible(u, req.params.id);
    const staff = can(u.role, "elections") && u.via !== "code";
    const all = getCandidates(db, e.id);
    const voter = isVoter(u, e);
    const met = (db.prepare("SELECT ref FROM xp WHERE user_id = ? AND kind = 'meet'").all(u.id) as { ref: string }[]).map((r) => r.ref);
    const averages = staff ? panelAverages(db, e) : {};
    return {
      ...e, voted_count: votedCount(e.id), eligible: e.seal?.eligible ?? eligibleVoters(db, e).length, can_see_results: canSeeResults(u.role, e), open_problem: staff ? openProblem(db, e) : null,
      positions: getPositions(db, e.id).map((p) => ({
        ...p, i_vote: voter && matches(u, p.voter_rules), i_can_stand: matches(u, e.voter_rules) && matches(u, p.candidate_rules),
        candidates: all.filter((c) => c.position_id === p.id && (c.status === "approved" || staff || c.user_id === u.id))
          .map((c) => ({ ...c, mine: c.user_id === u.id, user_id: staff ? c.user_id : undefined, panel: staff ? averages[c.id] ?? null : undefined })),
      })),
      me: { voter, voted: hasVoted(db, e.id, u.id), needs_vote: e.phase === "voting" && voter && !hasVoted(db, e.id, u.id) && ballotPositions(u, e).length > 0, met },
    };
  });

  app.patch<{ Params: { id: string } }>("/api/elections/:id", async (req) => {
    const u = guard.perm(req, "elections");
    const e = getElection(db, req.params.id);
    const b = ElectionPatch.parse(req.body);
    if (!BEFORE_VOTING.includes(e.phase)) {
      const extra = Object.keys(b).filter((k) => !["description", "closes_at", "public_page", "qa"].includes(k));
      if (extra.length) fail(409, "Voting has started. Only the description, closing time, public page and Q&A can still change.");
      if (b.closes_at !== undefined && e.phase !== "voting") fail(409, "Voting is already over.");
      if (b.closes_at && b.closes_at <= now()) fail(400, "Pick a closing time in the future, or close voting now.");
    }
    const opens = b.opens_at === undefined ? e.opens_at : b.opens_at, closes = b.closes_at === undefined ? e.closes_at : b.closes_at;
    if (opens && closes && closes <= opens) fail(400, "Voting has to close after it opens.");
    db.transaction(() => { patchElection(e.id, b); audit(db, u, "election.edited", e.title, { fields: Object.keys(b), ...(b.closes_at !== undefined ? { closes_at: b.closes_at } : {}) }); })();
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/api/elections/:id", async (req) => {
    const u = guard.perm(req, "elections");
    const e = getElection(db, req.params.id);
    if (!["draft", "cancelled"].includes(e.phase)) fail(409, "Only drafts and cancelled elections can be deleted.");
    db.transaction(() => { db.prepare("DELETE FROM elections WHERE id = ?").run(e.id); audit(db, u, "election.deleted", e.title); })();
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/elections/:id/phase", async (req) => {
    const u = guard.perm(req, "elections");
    const e = getElection(db, req.params.id);
    const { to } = z.object({ to: z.enum(PHASES) }).parse(req.body);
    if (!NEXT_PHASES[e.phase].includes(to)) fail(409, `An election can't go from ${e.phase} to ${to}.`);
    if (to === "voting") { const p = openProblem(db, e); if (p) fail(409, p); if (e.opens_at && e.opens_at > now()) patchElection(e.id, { opens_at: now() }); }
    setPhase(db, e, to, u);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/elections/:id/positions", async (req) => {
    const u = guard.perm(req, "elections");
    const e = getElection(db, req.params.id);
    editable(e);
    const b = PositionShape.parse(req.body);
    const id = db.transaction(() => { audit(db, u, "position.added", b.title, { election: e.title }); return insertPosition(e.id, { ...b, sort: getPositions(db, e.id).length }); })();
    return { id };
  });
  app.patch<{ Params: { id: string } }>("/api/positions/:id", async (req) => {
    const u = guard.perm(req, "elections");
    const p = getPosition(db, req.params.id);
    const e = getElection(db, p.election_id);
    editable(e);
    const b = PositionShape.parse({ ...p, ...(req.body as object) });
    if (b.method === "yesno" || b.method === "panel") b.config = {};
    db.transaction(() => {
      db.prepare("UPDATE positions SET title=?, description=?, seats=?, method=?, config=?, voter_rules=?, candidate_rules=?, sort=? WHERE id=?")
        .run(b.title, b.description, b.seats, b.method, JSON.stringify(b.config), JSON.stringify(b.voter_rules), JSON.stringify(b.candidate_rules), b.sort, p.id);
      audit(db, u, "position.edited", b.title, { election: e.title });
    })();
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/api/positions/:id", async (req) => {
    const u = guard.perm(req, "elections");
    const p = getPosition(db, req.params.id);
    const e = getElection(db, p.election_id);
    editable(e);
    db.transaction(() => { db.prepare("DELETE FROM positions WHERE id = ?").run(p.id); audit(db, u, "position.removed", p.title, { election: e.title }); })();
    return { ok: true };
  });

  // Candidates
  app.post<{ Params: { id: string } }>("/api/positions/:id/candidates", async (req) => {
    const u = guard.perm(req, "elections");
    const p = getPosition(db, req.params.id);
    editable(getElection(db, p.election_id));
    const b = CandidateShape.extend({ user_id: z.string().nullable().optional() }).parse(req.body);
    const person = b.user_id ? (db.prepare("SELECT * FROM users WHERE id = ?").get(b.user_id) as UserRow | undefined) ?? fail(404, "That person doesn't exist.") : null;
    if (person && !matches(person, p.candidate_rules)) fail(400, `${person.name} doesn't meet the rules for ${p.title}.`);
    if (person && db.prepare("SELECT 1 FROM candidates WHERE position_id = ? AND user_id = ?").get(p.id, person.id)) fail(409, `${person.name} is already standing for ${p.title}.`);
    const name = b.name ?? person?.name ?? fail(400, "Enter a name.");
    const id = db.transaction(() => {
      audit(db, u, "candidate.added", name, { position: p.title });
      return addCandidate(p, { ...b, name, user_id: person?.id ?? null, pawn: b.pawn ?? (person ? JSON.parse(person.pawn) : undefined) }, "approved");
    })();
    return { id };
  });
  app.post<{ Params: { id: string } }>("/api/positions/:id/nominate", async (req) => {
    const u = guard.user(req);
    const p = getPosition(db, req.params.id);
    const e = getElection(db, p.election_id);
    if (e.phase !== "nominations" || e.nomination !== "open") fail(409, "Nominations aren't open.");
    if (!matches(u, e.voter_rules) || !matches(u, p.candidate_rules)) fail(403, "You don't meet the rules for this position.");
    if (db.prepare("SELECT 1 FROM candidates WHERE position_id = ? AND user_id = ?").get(p.id, u.id)) fail(409, "You've already entered for this position.");
    const b = CandidateShape.parse(req.body);
    const id = db.transaction(() => { audit(db, u, "candidate.nominated", u.name, { position: p.title }); return addCandidate(p, { ...b, name: u.name, user_id: u.id, pawn: JSON.parse(u.pawn) }, "pending"); })();
    return { id, xp: award(db, u.id, "nominate", p.id) };
  });
  app.patch<{ Params: { id: string } }>("/api/candidates/:id", async (req) => {
    const u = guard.user(req);
    const c = getCandidate(db, req.params.id);
    const staff = can(u.role, "elections") && u.via !== "code";
    if (!staff && c.user_id !== u.id) fail(403, "You can only edit your own campaign.");
    editable(getElection(db, getPosition(db, c.position_id).election_id));
    const b = CandidateShape.parse(req.body);
    if (!staff) { delete b.name; delete b.pawn; }
    db.transaction(() => {
      for (const [k, v] of Object.entries(b)) if (v !== undefined) db.prepare(`UPDATE candidates SET ${k} = ? WHERE id = ?`).run(k === "pawn" ? JSON.stringify(v) : v, c.id);
      audit(db, u, "candidate.edited", c.name, { fields: Object.keys(b) });
    })();
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/candidates/:id/status", async (req) => {
    const u = guard.user(req);
    const c = getCandidate(db, req.params.id);
    const b = z.object({ status: z.enum(["approved", "rejected", "withdrawn", "pending"]), reason: z.string().trim().max(500).default("") }).parse(req.body);
    const staff = can(u.role, "elections") && u.via !== "code";
    if (!staff && !(c.user_id === u.id && b.status === "withdrawn")) fail(403, "Your role doesn't allow that.");
    if (b.status === "rejected" && !b.reason) fail(400, "Give a reason, so the candidate knows why.");
    editable(getElection(db, getPosition(db, c.position_id).election_id));
    db.transaction(() => { db.prepare("UPDATE candidates SET status = ?, reason = ? WHERE id = ?").run(b.status, b.reason, c.id); audit(db, u, `candidate.${b.status}`, c.name, b.reason ? { reason: b.reason } : {}); })();
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/candidates/:id/meet", async (req) => {
    const u = guard.user(req);
    const c = getCandidate(db, req.params.id);
    if (c.status !== "approved") fail(404, "That candidate doesn't exist.");
    visible(u, getPosition(db, c.position_id).election_id);
    return { xp: award(db, u.id, "meet", c.id) };
  });

  // Voting
  app.get<{ Params: { id: string } }>("/api/elections/:id/ballot", async (req) => {
    const u = guard.user(req);
    const e = visible(u, req.params.id);
    if (e.phase !== "voting") fail(409, "Voting isn't open.");
    if (!isVoter(u, e)) fail(403, "You're not on the voter list for this election.");
    if (hasVoted(db, e.id, u.id)) fail(409, "You've already voted in this election.");
    const all = getCandidates(db, e.id).filter((c) => c.status === "approved");
    return {
      id: e.id, title: e.title, closes_at: e.closes_at,
      positions: ballotPositions(u, e).map((p) => {
        const cs = all.filter((c) => c.position_id === p.id).map((c) => ({ id: c.id, name: c.name, tagline: c.tagline, manifesto: c.manifesto, symbol: c.symbol, pawn: c.pawn, photo: c.photo }));
        // Fresh random order each time, so nobody gains from being listed first.
        if (e.shuffle) for (let i = cs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cs[i], cs[j]] = [cs[j], cs[i]]; }
        return { id: p.id, title: p.title, description: p.description, seats: p.seats, method: p.method, config: p.config, candidates: cs };
      }),
    };
  });

  app.post<{ Params: { id: string } }>("/api/elections/:id/ballot", async (req) => {
    const u = guard.user(req);
    const { choices } = z.object({ choices: z.record(z.string(), z.unknown()) }).parse(req.body);
    return db.transaction(() => {
      const e = visible(u, req.params.id);
      if (e.phase !== "voting") fail(409, "Voting isn't open.");
      if (!isVoter(u, e)) fail(403, "You're not on the voter list for this election.");
      if (hasVoted(db, e.id, u.id)) fail(409, "You've already voted in this election.");
      const mine = ballotPositions(u, e);
      if (!mine.length) fail(409, "There's nothing for you to vote on here.");
      const all = getCandidates(db, e.id).filter((c) => c.status === "approved");
      const clean = Object.fromEntries(mine.map((p) => {
        try { return [p.id, validateChoice(p.method, p.seats, p.config, all.filter((c) => c.position_id === p.id).map((c) => c.id), choices[p.id])]; }
        catch (err) { return fail(400, `${p.title}: ${(err as Error).message}`); }
      }));
      const receipt = randomCode(4), body = JSON.stringify(clean), hash = ballotHash(normalCode(receipt), body);
      db.prepare("INSERT INTO participation VALUES (?,?,?)").run(e.id, u.id, now());
      db.prepare("INSERT INTO ballots VALUES (?,?,?,?)").run(normalCode(receipt), e.id, body, hash);
      // Never logged: who the receipt belongs to. The voter is the only one who learns it.
      return { receipt, fingerprint: hash, xp: award(db, u.id, "vote", e.id) };
    })();
  });

  app.get<{ Params: { receipt: string } }>("/api/verify/:receipt", async (req) => {
    throttle.check(`verify|${req.ip}`, 100);
    const code = normalCode(req.params.receipt);
    const b = db.prepare("SELECT b.*, e.title, e.phase, e.id eid FROM ballots b JOIN elections e ON e.id = b.election_id WHERE receipt = ?").get(code) as any;
    if (!b) { throttle.miss(`verify|${req.ip}`); return fail(404, "No ballot has that receipt. Check the letters and numbers."); }
    const hash = ballotHash(code, b.choices);
    const e = getElection(db, b.eid);
    const seal = checkSeal(db, e);
    // What was voted is never shown here. A receipt that proves a vote could be bought or demanded.
    return { election: e.title, phase: e.phase, fingerprint: hash, intact: hash === b.hash, sealed: !!seal, sealOk: seal?.ok ?? null, root: e.seal?.root ?? null };
  });
  app.post<{ Params: { receipt: string } }>("/api/verify/:receipt/claim", async (req) => {
    const u = guard.user(req);
    const b = db.prepare("SELECT election_id FROM ballots WHERE receipt = ?").get(normalCode(req.params.receipt)) as { election_id: string } | undefined;
    if (!b || !hasVoted(db, b.election_id, u.id)) return { xp: 0 };
    return { xp: award(db, u.id, "verify", b.election_id) };
  });

  // Results
  app.get<{ Params: { id: string } }>("/api/elections/:id/results", async (req) => {
    const u = guard.user(req);
    const e = visible(u, req.params.id);
    if (!canSeeResults(u.role, e)) fail(403, e.phase === "closed" ? "The count is being checked. Results aren't out yet." : "Results stay sealed until voting closes.");
    const r = results(db, e);
    const seal = checkSeal(db, e);
    const byHour = can(u.role, "monitor") ? (db.prepare("SELECT substr(voted_at, 1, 13) h, COUNT(*) n FROM participation WHERE election_id = ? GROUP BY h ORDER BY h").all(e.id) as { h: string; n: number }[]) : undefined;
    return { id: e.id, title: e.title, phase: e.phase, closes_at: e.closes_at, ...r, sealOk: seal?.ok ?? null, byHour };
  });
  app.get<{ Params: { id: string } }>("/api/elections/:id/results.csv", async (req, reply) => {
    const u = guard.perm(req, "monitor");
    const e = getElection(db, req.params.id);
    if (!canSeeResults(u.role, e)) fail(403, "Results stay sealed until voting closes.");
    const r = results(db, e);
    const rows: unknown[][] = [["Election", e.title], ["Ballots", r.ballots], ["Eligible voters", r.eligible], ["Turnout %", Number(r.turnout.toFixed(2))], ["Seal", e.seal?.root ?? ""], [], ["Position", "Method", "Seats", "Candidate", "Votes", "Vote share %", "Panel %", "Final score", "Elected"]];
    for (const p of r.positions) {
      for (const row of p.result.rows) rows.push([p.title, p.method, p.seats, p.candidates.find((c) => c.id === row.id)?.name, Number(row.votes.toFixed(3)), Number(row.share.toFixed(2)), row.panel === null ? "" : Number(row.panel.toFixed(2)), Number(row.score.toFixed(2)), p.result.winners.includes(row.id) ? "Yes" : ""]);
      if (p.result.notaVotes !== null) rows.push([p.title, p.method, p.seats, "None of the above", p.result.notaVotes]);
    }
    return reply.type("text/csv; charset=utf-8").header("content-disposition", `attachment; filename="results.csv"`).send(csv(rows));
  });
  // Anonymous ballots for an independent recount. Receipts are left out, only fingerprints go in.
  app.get<{ Params: { id: string } }>("/api/elections/:id/ballots.json", async (req, reply) => {
    guard.perm(req, "monitor");
    const e = getElection(db, req.params.id);
    if (!e.seal) fail(409, "Ballots can be exported once voting closes.");
    const ballots = (db.prepare("SELECT hash, choices FROM ballots WHERE election_id = ? ORDER BY hash").all(e.id) as any[]).map((b) => ({ fingerprint: b.hash, choices: JSON.parse(b.choices) }));
    return reply.header("content-disposition", `attachment; filename="ballots.json"`).send({ election: e.title, seal: e.seal, nota: NOTA, positions: getPositions(db, e.id), candidates: getCandidates(db, e.id).map((c) => ({ id: c.id, name: c.name, position_id: c.position_id, status: c.status })), ballots });
  });

  app.post<{ Params: { id: string } }>("/api/positions/:id/tiebreak", async (req) => {
    const u = guard.perm(req, "elections");
    const p = getPosition(db, req.params.id);
    const e = getElection(db, p.election_id);
    if (e.phase !== "closed") fail(409, "Ties are settled after voting closes and before results go out.");
    const b = z.object({ winners: z.array(z.string()), reason: z.string().trim().min(3, "Say how the tie was settled.").max(500) }).parse(req.body);
    const r = results(db, e).positions.find((x) => x.id === p.id)!;
    const tie = r.result.tie ?? fail(409, "There's no tie to settle here.");
    if (new Set(b.winners).size !== tie.seats || b.winners.some((id) => !tie.ids.includes(id))) fail(400, `Pick ${tie.seats} of the tied candidates.`);
    db.transaction(() => {
      db.prepare("UPDATE positions SET tiebreak = ? WHERE id = ?").run(JSON.stringify(b.winners), p.id);
      audit(db, u, "position.tiebreak", p.title, { winners: b.winners.map((id) => r.candidates.find((c) => c.id === id)?.name), reason: b.reason });
    })();
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/positions/:id/runoff", async (req) => {
    const u = guard.perm(req, "elections");
    const p = getPosition(db, req.params.id);
    const e = getElection(db, p.election_id);
    if (!["closed", "published"].includes(e.phase)) fail(409, "Close voting first.");
    const r = results(db, e).positions.find((x) => x.id === p.id)!;
    const ids = r.result.tie ? r.result.tie.ids : r.result.rows.slice(0, p.seats + 1).map((x) => x.id);
    if (ids.length < 2) fail(409, "A run-off needs at least two candidates.");
    const id = uid();
    db.transaction(() => {
      db.prepare("INSERT INTO elections (id, title, description, template, phase, nomination, voter_rules, criteria, public_page, parent_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(id, `${p.title} run-off`, `Run-off from ${e.title}.`, "blank", "draft", "staff", JSON.stringify(e.voter_rules), JSON.stringify(e.criteria), e.public_page ? 1 : 0, e.id, u.id, now());
      const pid = insertPosition(id, PositionShape.parse({ title: p.title, description: p.description, seats: r.result.tie?.seats ?? p.seats, method: "plurality", voter_rules: p.voter_rules, candidate_rules: p.candidate_rules }));
      for (const c of getCandidates(db, e.id).filter((c) => ids.includes(c.id))) addCandidate({ ...p, id: pid }, c, "approved");
      audit(db, u, "election.runoff", `${p.title} run-off`, { from: e.title });
    })();
    return { id };
  });

  // Questions to candidates
  app.get<{ Params: { id: string } }>("/api/elections/:id/questions", async (req) => {
    const u = guard.user(req);
    const e = visible(u, req.params.id);
    const staff = can(u.role, "elections");
    const names = new Map(getCandidates(db, e.id).map((c) => [c.id, c]));
    return (db.prepare("SELECT q.*, (SELECT COUNT(*) FROM upvotes v WHERE v.question_id = q.id) votes, EXISTS(SELECT 1 FROM upvotes v WHERE v.question_id = q.id AND v.user_id = ?) mine FROM questions q WHERE election_id = ? ORDER BY votes DESC, created_at").all(u.id, e.id) as any[])
      .filter((q) => !q.hidden || staff)
      .map((q) => ({ id: q.id, author: q.author, body: q.body, hidden: !!q.hidden, votes: q.votes, mine: !!q.mine, created_at: q.created_at,
        answers: (db.prepare("SELECT * FROM answers WHERE question_id = ? ORDER BY created_at").all(q.id) as any[]).map((a) => ({ candidate_id: a.candidate_id, name: names.get(a.candidate_id)?.name, pawn: names.get(a.candidate_id)?.pawn, body: a.body })) }));
  });
  const question = (id: string) => (db.prepare("SELECT * FROM questions WHERE id = ?").get(id) as any) ?? fail(404, "That question is gone.");
  const qaOpen = (e: Election) => { if (!e.qa || !["nominations", "campaign", "voting"].includes(e.phase)) fail(409, "Questions are closed."); };
  app.post<{ Params: { id: string } }>("/api/elections/:id/questions", async (req) => {
    const u = guard.user(req);
    const e = visible(u, req.params.id);
    qaOpen(e);
    if (!isVoter(u, e) && !can(u.role, "elections")) fail(403, "Only voters in this election can ask.");
    const { body } = z.object({ body: z.string().trim().min(5, "Write a full question.").max(400) }).parse(req.body);
    if ((db.prepare("SELECT COUNT(*) n FROM questions WHERE election_id = ? AND user_id = ?").get(e.id, u.id) as { n: number }).n >= 5) fail(429, "You've asked five questions. Upvote others instead.");
    const id = uid();
    db.prepare("INSERT INTO questions (id, election_id, user_id, author, body, created_at) VALUES (?,?,?,?,?,?)").run(id, e.id, u.id, u.name, body, now());
    return { id, xp: award(db, u.id, "question", e.id) };
  });
  app.post<{ Params: { id: string } }>("/api/questions/:id/upvote", async (req) => {
    const u = guard.user(req);
    qaOpen(visible(u, question(req.params.id).election_id));
    if (!db.prepare("DELETE FROM upvotes WHERE question_id = ? AND user_id = ?").run(req.params.id, u.id).changes) db.prepare("INSERT INTO upvotes VALUES (?,?)").run(req.params.id, u.id);
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/questions/:id/answer", async (req) => {
    const u = guard.user(req);
    const q = question(req.params.id);
    qaOpen(getElection(db, q.election_id));
    const b = z.object({ candidate_id: z.string(), body: z.string().trim().min(1).max(1500) }).parse(req.body);
    const c = getCandidate(db, b.candidate_id);
    if (c.user_id !== u.id || c.status !== "approved" || getPosition(db, c.position_id).election_id !== q.election_id) fail(403, "Only the candidate can answer.");
    db.prepare("INSERT INTO answers VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET body = excluded.body").run(q.id, c.id, b.body, now());
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/questions/:id/hide", async (req) => {
    const u = guard.perm(req, "elections");
    const q = question(req.params.id);
    const { hidden } = z.object({ hidden: z.boolean() }).parse(req.body);
    db.transaction(() => { db.prepare("UPDATE questions SET hidden = ? WHERE id = ?").run(hidden ? 1 : 0, q.id); audit(db, u, hidden ? "question.hidden" : "question.shown", q.body.slice(0, 80)); })();
    return { ok: true };
  });

  // Interview panel
  const PANEL_PHASES = ["nominations", "campaign", "voting"];
  app.get("/api/panel", async (req) => {
    const u = guard.perm(req, "evaluate");
    return listElections(db).filter((e) => e.panel && PANEL_PHASES.includes(e.phase)).map((e) => {
      const mine = new Map((db.prepare("SELECT * FROM evaluations WHERE evaluator_id = ?").all(u.id) as any[]).map((v) => [v.candidate_id, v]));
      const cs = getCandidates(db, e.id).filter((c) => c.status === "approved" && c.user_id !== u.id);
      return { id: e.id, title: e.title, phase: e.phase, criteria: e.criteria, positions: getPositions(db, e.id).map((p) => ({ id: p.id, title: p.title, method: p.method, config: p.config,
        candidates: cs.filter((c) => c.position_id === p.id).map((c) => { const v = mine.get(c.id); return { ...c, user_id: undefined, evaluation: v ? { scores: JSON.parse(v.scores), remarks: v.remarks, updated_at: v.updated_at } : null }; }) })) };
    });
  });
  app.put<{ Params: { id: string } }>("/api/candidates/:id/evaluation", async (req) => {
    const u = guard.perm(req, "evaluate");
    const c = getCandidate(db, req.params.id);
    const e = getElection(db, getPosition(db, c.position_id).election_id);
    if (!e.panel || !PANEL_PHASES.includes(e.phase)) fail(409, "The panel isn't scoring this election now.");
    if (c.user_id === u.id) fail(403, "You can't score yourself.");
    if (c.status !== "approved") fail(409, "This candidate isn't approved.");
    const b = z.object({ scores: z.record(z.string(), z.number().int().min(1).max(5)), remarks: z.string().trim().max(1000).default("") }).parse(req.body);
    const missing = e.criteria.find((k) => !b.scores[k.id]);
    if (missing) fail(400, `Score "${missing.label}" too.`);
    const scores = Object.fromEntries(e.criteria.map((k) => [k.id, b.scores[k.id]]));
    db.prepare("INSERT INTO evaluations VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET scores = excluded.scores, remarks = excluded.remarks, updated_at = excluded.updated_at").run(c.id, u.id, u.name, JSON.stringify(scores), b.remarks, now());
    audit(db, u, "candidate.scored", c.name, { election: e.title });
    return { ok: true, xp: award(db, u.id, "evaluate", c.id) };
  });
  app.get<{ Params: { id: string } }>("/api/elections/:id/scorecards", async (req) => {
    guard.perm(req, "elections");
    const e = getElection(db, req.params.id);
    const cards = db.prepare("SELECT v.* FROM evaluations v JOIN candidates c ON c.id = v.candidate_id JOIN positions p ON p.id = c.position_id WHERE p.election_id = ? ORDER BY v.updated_at").all(e.id) as any[];
    return { averages: panelAverages(db, e), cards: cards.map((v) => ({ ...v, scores: JSON.parse(v.scores) })) };
  });

  // Public pages, no sign-in
  app.get<{ Params: { id: string } }>("/api/public/elections/:id", async (req) => {
    const e = getElection(db, req.params.id);
    if (!e.public_page || e.phase === "draft") fail(404, "This election has no public page.");
    const show = e.phase === "published" || (e.live_results && ["voting", "closed"].includes(e.phase));
    const cs = getCandidates(db, e.id).filter((c) => c.status === "approved");
    return { id: e.id, title: e.title, description: e.description, phase: e.phase, opens_at: e.opens_at, closes_at: e.closes_at, voted: votedCount(e.id), eligible: e.seal?.eligible ?? eligibleVoters(db, e).length,
      positions: getPositions(db, e.id).map((p) => ({ id: p.id, title: p.title, candidates: cs.filter((c) => c.position_id === p.id).map((c) => ({ id: c.id, name: c.name, tagline: c.tagline, symbol: c.symbol, pawn: c.pawn, photo: c.photo })) })),
      results: show ? results(db, e) : null };
  });
}
