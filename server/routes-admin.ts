import type { FastifyInstance } from "fastify";
import { createReadStream, rmSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { can, ORG_KINDS, ROLES, type OrgKind, type Role } from "../shared/types";
import type { Ctx } from "./app";
import { fail, hashPassword } from "./auth";
import { audit, defaultCriteria, getOrg, insertUser, normalCode, now, randomCode, setOrg, sha256, uid, verifyAudit, type UserRow } from "./db";
import { eligibleVoters, listElections } from "./elections";
import { csv } from "./routes-elections";
import { Email, Name } from "./routes-account";
import { defaultPawn, SYMBOLS } from "../shared/types";

const Attributes = z.record(z.string().trim().min(1).max(40), z.string().trim().max(80));
const PersonShape = z.object({ name: Name, email: Email.nullable().or(z.literal("").transform(() => null)), identifier: z.string().trim().max(60).nullable().transform((s) => s || null), department: z.string().trim().max(80), attributes: Attributes, role: z.enum(ROLES), can_vote: z.boolean(), status: z.enum(["active", "disabled"]) });

export function adminRoutes(app: FastifyInstance, { db, dataDir, guard }: Ctx) {
  const person = (id: string) => (db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined) ?? fail(404, "That person doesn't exist.");
  const senior = (r: Role) => r === "owner" || r === "admin";
  /** Only an owner can touch or create owners and admins. */
  const mayManage = (actor: UserRow, target: { role: Role; id?: string }, nextRole?: Role) => {
    if (actor.role !== "owner" && ((senior(target.role) && target.id !== actor.id) || (nextRole && senior(nextRole) && nextRole !== target.role))) fail(403, "Only an owner can manage admins and owners.");
  };
  const lastOwner = (id: string) => !db.prepare("SELECT 1 FROM users WHERE role = 'owner' AND status = 'active' AND id != ?").get(id);

  app.get("/api/people", async (req) => {
    guard.perm(req, "peopleView");
    return (db.prepare("SELECT * FROM users ORDER BY status = 'pending' DESC, name COLLATE NOCASE").all() as UserRow[]).map((u) => ({
      id: u.id, name: u.name, email: u.email, identifier: u.identifier, department: u.department, attributes: JSON.parse(u.attributes), role: u.role, status: u.status, can_vote: !!u.can_vote, pawn: JSON.parse(u.pawn), has_password: !!u.password_hash, has_code: !!u.code_hash,
    }));
  });
  app.post("/api/people", async (req) => {
    const actor = guard.perm(req, "people");
    const b = PersonShape.omit({ status: true }).partial({ email: true, identifier: true, department: true, attributes: true, role: true, can_vote: true }).parse(req.body);
    if (!b.email && !b.identifier) fail(400, "Add an email or an ID, so they can sign in.");
    mayManage(actor, { role: "voter" }, b.role);
    const password = randomCode(3);
    const id = insertUser(db, { ...b, password_hash: await hashPassword(password), must_change: true });
    audit(db, actor, "person.added", b.name, { role: b.role ?? "voter" });
    return { id, password };
  });
  app.patch<{ Params: { id: string } }>("/api/people/:id", async (req) => {
    const actor = guard.perm(req, "people");
    const u = person(req.params.id);
    const b = PersonShape.partial().parse(req.body);
    mayManage(actor, u, b.role);
    if (u.role === "owner" && lastOwner(u.id) && ((b.role && b.role !== "owner") || b.status === "disabled")) fail(409, "Keep at least one active owner.");
    db.transaction(() => {
      for (const [k, v] of Object.entries(b)) if (v !== undefined) db.prepare(`UPDATE users SET ${k} = ? WHERE id = ?`).run(typeof v === "boolean" ? Number(v) : k === "attributes" ? JSON.stringify(v) : (v as string | null), u.id);
      if (b.status === "disabled") db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
      audit(db, actor, "person.edited", u.name, { fields: Object.keys(b), ...(b.role && b.role !== u.role ? { role: `${u.role} to ${b.role}` } : {}), ...(b.status ? { status: b.status } : {}) });
    })();
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/api/people/:id", async (req) => {
    const actor = guard.perm(req, "people");
    const u = person(req.params.id);
    mayManage(actor, u);
    if (u.id === actor.id) fail(409, "You can't remove yourself.");
    if (db.prepare("SELECT 1 FROM participation WHERE user_id = ?").get(u.id)) fail(409, "They've voted, so their record has to stay. Turn the account off instead.");
    db.transaction(() => { db.prepare("DELETE FROM users WHERE id = ?").run(u.id); audit(db, actor, "person.removed", u.name); })();
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/api/people/:id/reset", async (req) => {
    const actor = guard.perm(req, "people");
    const u = person(req.params.id);
    mayManage(actor, u);
    const password = randomCode(3);
    const hash = await hashPassword(password);
    db.transaction(() => {
      db.prepare("UPDATE users SET password_hash = ?, must_change = 1 WHERE id = ?").run(hash, u.id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
      audit(db, actor, "person.password_reset", u.name);
    })();
    return { password };
  });
  app.post("/api/people/import", { bodyLimit: 5_000_000 }, async (req) => {
    const actor = guard.perm(req, "people");
    const { rows } = z.object({ rows: z.array(z.record(z.string(), z.string().max(300))).min(1, "The file has no rows.").max(20_000) }).parse(req.body);
    let created = 0, updated = 0;
    const errors: string[] = [];
    db.transaction(() => {
      rows.forEach((row, i) => {
        const { name = "", email = "", identifier = "", department = "", ...rest } = row;
        const parsed = z.object({ name: Name, email: Email.or(z.literal("")), attributes: Attributes }).safeParse({ name, email: email.trim(), attributes: Object.fromEntries(Object.entries(rest).filter(([, v]) => v.trim())) });
        if (!parsed.success) return void errors.push(`Row ${i + 2}: ${parsed.error.issues[0].message}`);
        const mail = parsed.data.email || null, ident = identifier.trim() || null;
        if (!mail && !ident) return void errors.push(`Row ${i + 2}: needs an email or an ID.`);
        const hits = db.prepare("SELECT * FROM users WHERE (identifier IS NOT NULL AND identifier = ?) OR (email IS NOT NULL AND email = ?)").all(ident, mail) as UserRow[];
        if (hits.length > 1) return void errors.push(`Row ${i + 2}: the email and ID belong to two different people.`);
        const hit = hits[0];
        if (hit && senior(hit.role) && actor.role !== "owner") return void errors.push(`Row ${i + 2}: only an owner can change ${hit.name}.`);
        if (hit) {
          db.prepare("UPDATE users SET name = ?, email = COALESCE(?, email), identifier = COALESCE(?, identifier), department = ?, attributes = ? WHERE id = ?").run(parsed.data.name, mail, ident, department.trim() || hit.department, JSON.stringify({ ...JSON.parse(hit.attributes), ...parsed.data.attributes }), hit.id);
          updated++;
        } else { insertUser(db, { name: parsed.data.name, email: mail, identifier: ident, department: department.trim(), attributes: parsed.data.attributes }); created++; }
      });
      audit(db, actor, "people.imported", `${created} added, ${updated} updated`, { errors: errors.length });
    })();
    return { created, updated, errors: errors.slice(0, 50), errorCount: errors.length };
  });
  // Codes are stored hashed, so this response is the only time they can be read.
  app.post("/api/people/codes", async (req) => {
    const actor = guard.perm(req, "people");
    const b = z.object({ ids: z.array(z.string()).optional(), election_id: z.string().optional(), only_missing: z.boolean().default(true) }).parse(req.body);
    let list = db.prepare("SELECT * FROM users WHERE status = 'active' AND can_vote = 1 ORDER BY department, name COLLATE NOCASE").all() as UserRow[];
    if (b.ids) { const s = new Set(b.ids); list = list.filter((u) => s.has(u.id)); }
    if (b.election_id) { const e = listElections(db).find((x) => x.id === b.election_id) ?? fail(404, "That election doesn't exist."); const s = new Set(eligibleVoters(db, e).map((u) => u.id)); list = list.filter((u) => s.has(u.id)); }
    if (b.only_missing) list = list.filter((u) => !u.code_hash);
    if (actor.role !== "owner") list = list.filter((u) => !senior(u.role) || u.id === actor.id);
    if (!list.length) fail(409, "Everyone here already has a code. Choose to replace codes if slips were lost.");
    return db.transaction(() => {
      const out = list.map((u) => { const code = randomCode(3); db.prepare("UPDATE users SET code_hash = ? WHERE id = ?").run(sha256(normalCode(code)), u.id); return { name: u.name, identifier: u.identifier, department: u.department, code }; });
      audit(db, actor, "people.codes_issued", `${out.length} voting codes`, { replaced: !b.only_missing });
      return out;
    })();
  });

  app.get("/api/overview", async (req) => {
    const u = guard.perm(req, "monitor");
    const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    return {
      people: count("SELECT COUNT(*) n FROM users WHERE status = 'active'"), voters: count("SELECT COUNT(*) n FROM users WHERE status = 'active' AND can_vote = 1"),
      pendingPeople: can(u.role, "people") ? count("SELECT COUNT(*) n FROM users WHERE status = 'pending'") : 0,
      pendingCandidates: db.prepare("SELECT c.id, c.name, p.title position, e.id election_id, e.title election FROM candidates c JOIN positions p ON p.id = c.position_id JOIN elections e ON e.id = p.election_id WHERE c.status = 'pending' AND e.phase IN ('draft','nominations','campaign')").all(),
      ballots: count("SELECT COUNT(*) n FROM participation"),
    };
  });

  // Turnout by group. Groups under three people are left out, so nobody can work out who hasn't voted.
  app.get("/api/league", async (req) => {
    guard.user(req);
    const groups = new Map<string, { eligible: number; voted: number }>();
    const recent = listElections(db).filter((e) => ["voting", "closed", "published"].includes(e.phase)).slice(0, 5);
    for (const e of recent) {
      const voted = new Set((db.prepare("SELECT user_id FROM participation WHERE election_id = ?").all(e.id) as { user_id: string }[]).map((r) => r.user_id));
      for (const v of eligibleVoters(db, e)) {
        if (!v.department) continue;
        const g = groups.get(v.department) ?? { eligible: 0, voted: 0 };
        g.eligible++; if (voted.has(v.id)) g.voted++;
        groups.set(v.department, g);
      }
    }
    const size = new Map((db.prepare("SELECT department d, COUNT(*) n FROM users WHERE status = 'active' AND can_vote = 1 GROUP BY department").all() as { d: string; n: number }[]).map((r) => [r.d, r.n]));
    return { elections: recent.map((e) => e.title), groups: [...groups].filter(([d]) => (size.get(d) ?? 0) >= 3).map(([name, g]) => ({ name, ...g, turnout: (g.voted / g.eligible) * 100 })).sort((a, b) => b.turnout - a.turnout) };
  });

  app.get("/api/announcements", async (req) => { guard.user(req); return db.prepare("SELECT * FROM announcements ORDER BY created_at DESC LIMIT 30").all(); });
  app.post("/api/announcements", async (req) => {
    const u = guard.perm(req, "elections");
    const b = z.object({ title: z.string().trim().min(3, "Add a headline.").max(120), body: z.string().trim().max(2000).default("") }).parse(req.body);
    db.prepare("INSERT INTO announcements VALUES (?,?,?,?,?)").run(uid(), b.title, b.body, u.name, now());
    audit(db, u, "notice.posted", b.title);
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/api/announcements/:id", async (req) => {
    const u = guard.perm(req, "elections");
    const a = (db.prepare("SELECT title FROM announcements WHERE id = ?").get(req.params.id) as { title: string } | undefined) ?? fail(404, "That notice is gone.");
    db.prepare("DELETE FROM announcements WHERE id = ?").run(req.params.id);
    audit(db, u, "notice.removed", a.title);
    return { ok: true };
  });

  app.get<{ Querystring: { before?: string; q?: string } }>("/api/audit", async (req) => {
    guard.perm(req, "audit");
    const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER, q = `%${(req.query.q ?? "").slice(0, 80)}%`;
    return (db.prepare("SELECT * FROM audit WHERE seq < ? AND (actor LIKE ? OR action LIKE ? OR target LIKE ?) ORDER BY seq DESC LIMIT 100").all(before, q, q, q) as any[]).map((r) => ({ ...r, detail: JSON.parse(r.detail) }));
  });
  app.get("/api/audit/verify", async (req) => { guard.perm(req, "audit"); return verifyAudit(db); });
  app.get("/api/audit.csv", async (req, reply) => {
    guard.perm(req, "audit");
    const rows = db.prepare("SELECT * FROM audit ORDER BY seq").all() as any[];
    return reply.type("text/csv; charset=utf-8").header("content-disposition", 'attachment; filename="audit.csv"').send(csv([["#", "Time (UTC)", "Who", "Action", "Target", "Detail", "Hash"], ...rows.map((r) => [r.seq, r.at, r.actor, r.action, r.target, r.detail, r.hash])]));
  });

  app.patch("/api/settings", async (req) => {
    const u = guard.perm(req, "settings");
    const b = z.object({ name: z.string().trim().min(2).max(80), kind: z.enum(Object.keys(ORG_KINDS) as [OrgKind, ...OrgKind[]]), motto: z.string().trim().max(160), logo: z.string().regex(/^\/uploads\/[\w-]+\.(png|jpg|webp)$/).nullable(), registration: z.enum(["off", "approval"]), gamification: z.boolean(), publicPortal: z.boolean() }).partial().parse(req.body);
    db.transaction(() => { setOrg(db, b); audit(db, u, "settings.edited", getOrg(db).name, { fields: Object.keys(b) }); })();
    return { ok: true };
  });
  app.get("/api/backup", async (req, reply) => {
    const u = guard.perm(req, "backup");
    audit(db, u, "server.backup", "Database downloaded");
    const file = path.join(dataDir, `backup-${uid()}.db`);
    await db.backup(file);
    const stream = createReadStream(file);
    stream.on("close", () => rmSync(file, { force: true }));
    return reply.type("application/octet-stream").header("content-disposition", `attachment; filename="votecrown-${now().slice(0, 10)}.db"`).send(stream);
  });

  app.get("/api/public/portal", async () => {
    const org = getOrg(db);
    if (!org.publicPortal) return [];
    return listElections(db).filter((e) => e.public_page && !["draft", "cancelled"].includes(e.phase)).slice(0, 12).map((e) => ({ id: e.id, title: e.title, phase: e.phase, opens_at: e.opens_at, closes_at: e.closes_at }));
  });

  // The old dashboard fixed which year and shift could stand for each position.
  const LEGACY_RULES: Record<string, [string, string]> = { Chairman: ["3", "1"], "Vice Chairman": ["3", "2"], Secretary: ["2", "1"], "Joint Secretary": ["2", "2"] };
  // Reads the JSON export of the old browser-only dashboard. Old passwords were plain text, so they are not carried over.
  app.post("/api/import-legacy", { bodyLimit: 5_000_000 }, async (req) => {
    const actor = guard.perm(req, "settings");
    const Str = z.union([z.string(), z.number()]).transform(String);
    const b = z.object({
      candidates: z.array(z.object({ id: Str, name: z.string().min(1), email: z.string().default(""), regNo: Str, shift: Str, department: z.string().default(""), year: Str, position: z.string() })).max(5000),
      ratings: z.array(z.object({ candidateId: Str, interviewer: z.string(), scores: z.record(z.string(), z.number()), remarks: z.string().default(""), ratedAt: z.string().default(now()) })).max(50_000).default([]),
    }).parse(req.body);
    if (!b.candidates.length) fail(400, "There are no candidates in that file.");
    return db.transaction(() => {
      const id = uid(), weight = JSON.stringify({ panelWeight: 40 });
      db.prepare("INSERT INTO elections (id, title, description, template, panel, criteria, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)").run(id, "Imported election", "Brought over from the earlier dashboard.", "office-bearers", 1, defaultCriteria(), actor.id, now());
      const positions = new Map<string, string>();
      [...new Set(b.candidates.map((c) => c.position))].forEach((title, sort) => {
        const pid = uid(), rule = LEGACY_RULES[title];
        db.prepare("INSERT INTO positions (id, election_id, title, config, candidate_rules, sort) VALUES (?,?,?,?,?,?)").run(pid, id, title, rule ? weight : "{}", JSON.stringify(rule ? [{ field: "year", values: [rule[0]] }, { field: "shift", values: [rule[1]] }] : []), sort);
        positions.set(title, pid);
      });
      const byKey = new Map<string, string>(), ids = new Map<string, string>();
      b.candidates.forEach((c, i) => {
        const key = `${c.regNo}|${c.position}`;
        if (!byKey.has(key)) {
          const u = db.prepare("SELECT id FROM users WHERE identifier = ? OR (email IS NOT NULL AND email = ?)").get(c.regNo, c.email) as { id: string } | undefined;
          const userId = u?.id ?? insertUser(db, { name: c.name, email: c.email || null, identifier: c.regNo, department: c.department, attributes: { year: c.year, shift: c.shift } });
          const cid = uid();
          db.prepare("INSERT INTO candidates (id, position_id, user_id, name, symbol, pawn, status, created_at) VALUES (?,?,?,?,?,?,'approved',?)").run(cid, positions.get(c.position), userId, c.name, SYMBOLS[i % SYMBOLS.length], JSON.stringify(defaultPawn(cid)), now());
          byKey.set(key, cid);
        }
        ids.set(c.id, byKey.get(key)!);
      });
      let ratings = 0;
      for (const r of b.ratings) {
        const cid = ids.get(r.candidateId);
        if (cid) ratings += db.prepare("INSERT OR REPLACE INTO evaluations VALUES (?,?,?,?,?,?)").run(cid, `legacy:${r.interviewer}`, r.interviewer, JSON.stringify(r.scores), r.remarks, r.ratedAt).changes;
      }
      audit(db, actor, "server.legacy_import", `${byKey.size} candidates`, { ratings });
      return { id, candidates: byKey.size, ratings };
    })();
  });
}
