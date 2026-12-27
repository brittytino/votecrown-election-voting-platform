import type { FastifyInstance } from "fastify";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { can, ORG_KINDS, PAWN_COLORS, PAWN_FACES, PAWN_HATS, PRODUCT, type OrgKind, type PawnHat } from "../shared/types";
import { BADGES, levelFor } from "../shared/game";
import type { Ctx } from "./app";
import { checkPassword, currentUser, endSession, fail, hashPassword, startSession } from "./auth";
import { audit, getOrg, insertUser, normalCode, setOrg, sha256, uid, type UserRow } from "./db";
import { award } from "./elections";

export const Password = z.string().min(10, "Use at least 10 characters.").max(200);
export const Name = z.string().trim().min(2, "Enter a name.").max(80);
export const Email = z.string().trim().email("Enter a valid email.").max(200);
const kinds = Object.keys(ORG_KINDS) as [OrgKind, ...OrgKind[]];

export function accountRoutes(app: FastifyInstance, { db, dataDir, guard, throttle }: Ctx) {
  const needsSetup = () => !db.prepare("SELECT 1 FROM users WHERE role = 'owner'").get();

  const profile = (u: UserRow & { via?: string }) => {
    const xpRows = db.prepare("SELECT kind, COUNT(*) n, SUM(amount) xp FROM xp WHERE user_id = ? GROUP BY kind").all(u.id) as { kind: string; n: number; xp: number }[];
    const xp = xpRows.reduce((a, r) => a + r.xp, 0);
    return {
      id: u.id, name: u.name, email: u.email, identifier: u.identifier, department: u.department, attributes: JSON.parse(u.attributes), role: u.role, pawn: JSON.parse(u.pawn), photo: u.photo,
      can_vote: !!u.can_vote, must_change: !!u.must_change, via: u.via, xp, ...levelFor(xp),
      badges: BADGES.map((b) => ({ ...b, have: Math.min(b.count, xpRows.find((r) => r.kind === b.kind)?.n ?? 0) })),
    };
  };

  app.get("/api/state", async (req) => {
    const u = currentUser(db, req);
    return { product: PRODUCT, setup: needsSetup(), org: getOrg(db), user: u ? profile(u) : null };
  });

  app.post("/api/setup", async (req, reply) => {
    const b = z.object({ org: z.string().trim().min(2, "Name your organisation.").max(80), kind: z.enum(kinds), name: Name, email: Email, password: Password, can_vote: z.boolean().default(false) }).parse(req.body);
    const hash = await hashPassword(b.password);
    const id = db.transaction(() => {
      if (!needsSetup()) fail(409, "This server is already set up.");
      setOrg(db, { name: b.org, kind: b.kind });
      const id = insertUser(db, { name: b.name, email: b.email, role: "owner", password_hash: hash, can_vote: b.can_vote });
      audit(db, { id, name: b.name }, "server.setup", b.org);
      return id;
    })();
    startSession(db, req, reply, id, "password");
    return { ok: true };
  });

  app.post("/api/auth/login", async (req, reply) => {
    const b = z.object({ login: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) }).parse(req.body);
    const key = b.login.toLowerCase();
    throttle.check(`${req.ip}|${key}`, 8);
    throttle.check(`login|${key}`, 40);
    const u = db.prepare("SELECT * FROM users WHERE email = ? OR identifier = ?").get(b.login, b.login) as UserRow | undefined;
    if (!(await checkPassword(b.password, u?.password_hash)) || !u) {
      throttle.miss(`${req.ip}|${key}`);
      throttle.miss(`login|${key}`);
      return fail(401, "That sign-in doesn't match. Check your details and try again.");
    }
    if (u.status === "pending") fail(403, "Your account is waiting for an admin to approve it.");
    if (u.status !== "active") fail(403, "This account is turned off. Ask an admin.");
    startSession(db, req, reply, u.id, "password");
    return { ok: true };
  });

  app.post("/api/auth/code", async (req, reply) => {
    const { code } = z.object({ code: z.string().max(40) }).parse(req.body);
    throttle.check(`code|${req.ip}`, 60);
    const u = db.prepare("SELECT * FROM users WHERE code_hash = ? AND status = 'active'").get(sha256(normalCode(code))) as UserRow | undefined;
    if (!u) { throttle.miss(`code|${req.ip}`); return fail(401, "That code isn't valid. Check the slip and try again."); }
    startSession(db, req, reply, u.id, "code");
    return { ok: true, name: u.name };
  });

  app.post("/api/auth/register", async (req) => {
    const org = getOrg(db);
    if (org.registration === "off") fail(403, "Sign-ups are closed. Ask an admin to add you.");
    const b = z.object({ name: Name, email: Email, identifier: z.string().trim().max(60).optional(), department: z.string().trim().max(80).default(""), attributes: z.record(z.string(), z.string().max(60)).default({}), password: Password }).parse(req.body);
    const allowed = ORG_KINDS[org.kind].fields;
    insertUser(db, { ...b, attributes: Object.fromEntries(Object.entries(b.attributes).filter(([k]) => allowed.includes(k))), status: "pending", password_hash: await hashPassword(b.password) });
    audit(db, null, "person.registered", b.name);
    return { ok: true };
  });

  app.post("/api/auth/logout", async (req, reply) => { endSession(db, req, reply); return { ok: true }; });

  app.post("/api/auth/password", async (req, reply) => {
    const u = guard.user(req);
    if (u.via === "code") fail(403, "Sign in with your password to change it.");
    const b = z.object({ current: z.string().max(200), next: Password }).parse(req.body);
    throttle.check(`pw|${u.id}`, 8);
    if (!(await checkPassword(b.current, u.password_hash))) { throttle.miss(`pw|${u.id}`); fail(400, "Your current password is wrong."); }
    if (b.current === b.next) fail(400, "Pick a password you haven't just used.");
    const hash = await hashPassword(b.next);
    db.prepare("UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?").run(hash, u.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
    startSession(db, req, reply, u.id, "password");
    return { ok: true };
  });

  app.patch("/api/me", async (req) => {
    const u = guard.user(req);
    const b = z.object({ pawn: z.object({ color: z.enum(PAWN_COLORS), face: z.enum(PAWN_FACES), hat: z.enum(Object.keys(PAWN_HATS) as [PawnHat, ...PawnHat[]]) }) }).parse(req.body);
    if (getOrg(db).gamification && PAWN_HATS[b.pawn.hat] > profile(u).level) fail(403, `That hat unlocks at level ${PAWN_HATS[b.pawn.hat]}.`);
    db.prepare("UPDATE users SET pawn = ? WHERE id = ?").run(JSON.stringify(b.pawn), u.id);
    db.prepare("UPDATE candidates SET pawn = ? WHERE user_id = ? AND position_id IN (SELECT p.id FROM positions p JOIN elections e ON e.id = p.election_id WHERE e.phase IN ('draft','nominations','campaign'))").run(JSON.stringify(b.pawn), u.id);
    return { ok: true, xp: award(db, u.id, "profile", "pawn") };
  });

  app.post("/api/uploads", { bodyLimit: 4_000_000 }, async (req) => {
    const u = guard.user(req);
    if (u.via === "code") fail(403, "Sign in with your password to upload pictures.");
    throttle.check(`upload|${u.id}`, can(u.role, "elections") ? 200 : 20);
    const { data } = z.object({ data: z.string() }).parse(req.body);
    const buf = Buffer.from(data.replace(/^data:[^,]*,/, ""), "base64");
    if (buf.length > 2_500_000) fail(400, "Pictures can be up to 2.5 MB.");
    const ext = buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "png"
      : buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? "jpg"
      : buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP" ? "webp" : fail(400, "Use a PNG, JPEG or WebP picture.");
    throttle.miss(`upload|${u.id}`, 3600_000);
    const name = `${uid()}.${ext}`;
    writeFileSync(path.join(dataDir, "uploads", name), buf);
    return { url: `/uploads/${name}` };
  });
}
