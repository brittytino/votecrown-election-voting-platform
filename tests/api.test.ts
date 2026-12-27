import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../server/app";
import { openDb, verifyAudit, type DB } from "../server/db";

let app: FastifyInstance, db: DB, dir: string;
type Session = { cookie: string };
const call = async (s: Session | null, method: any, url: string, payload?: any) => {
  const r = await app.inject({ method, url: `/api${url}`, payload, headers: { "x-votecrown": "1", ...(s ? { cookie: s.cookie } : {}) } });
  const c = r.cookies.find((x) => x.name === "votecrown" && x.value);
  return { status: r.statusCode, body: r.headers["content-type"]?.includes("json") ? r.json() : r.body, session: c ? { cookie: `votecrown=${c.value}` } : null };
};
const ok = async (...a: Parameters<typeof call>) => { const r = await call(...a); expect(r.body?.error).toBeUndefined(); expect(r.status).toBe(200); return r.body; };

let owner: Session;
const PW = "long-enough-password";
async function add(name: string, role = "voter", extra: any = {}) {
  const { id, password } = await ok(owner, "POST", "/people", { name, identifier: name, role, ...extra });
  const first = (await call(null, "POST", "/auth/login", { login: name, password })).session!;
  const s = (await call(first, "POST", "/auth/password", { current: password, next: PW })).session!;
  return { id, s };
}
async function setup(template = "class-rep") {
  const { id } = await ok(owner, "POST", "/elections", { template, title: "Test election" });
  return id as string;
}
const go = (id: string, to: string, s = owner) => ok(s, "POST", `/elections/${id}/phase`, { to });

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "votecrown-"));
  db = openDb(path.join(dir, "t.db"));
  app = await buildApp({ db, dataDir: dir });
  owner = (await call(null, "POST", "/setup", { org: "Test org", kind: "class", name: "Olive", email: "o@test.dev", password: PW })).session!;
});
afterEach(async () => { await app.close(); db.close(); rmSync(dir, { recursive: true }); });

describe("a full election", () => {
  it("runs from nomination to verified results, keeping votes secret", async () => {
    const [ann, ben, cat] = [await add("ann"), await add("ben"), await add("cat")];
    const id = await setup();
    const [rep, dep] = (await ok(owner, "GET", `/elections/${id}`)).positions;
    expect((await call(ann.s, "GET", `/elections/${id}`)).status).toBe(404); // drafts are hidden

    await go(id, "nominations");
    const { id: annC } = await ok(ann.s, "POST", `/positions/${rep.id}/nominate`, { tagline: "Hi" });
    expect((await call(ann.s, "POST", `/positions/${rep.id}/nominate`, {})).status).toBe(409);
    expect((await call(ben.s, "PATCH", `/candidates/${annC}`, { tagline: "Hacked" })).status).toBe(403);
    expect((await call(ann.s, "POST", `/candidates/${annC}/status`, { status: "approved" })).status).toBe(403);
    expect((await ok(ben.s, "GET", `/elections/${id}`)).positions[0].candidates).toHaveLength(0);
    await ok(owner, "POST", `/candidates/${annC}/status`, { status: "approved" });
    const { id: benC } = await ok(owner, "POST", `/positions/${rep.id}/candidates`, { user_id: ben.id });
    expect((await call(owner, "POST", `/elections/${id}/phase`, { to: "voting" })).body.error).toContain("no approved candidates");
    await ok(owner, "POST", `/positions/${dep.id}/candidates`, { name: "Dee" });
    await go(id, "voting");

    expect((await call(owner, "PATCH", `/positions/${rep.id}`, { seats: 2 })).status).toBe(409);
    expect((await call(owner, "GET", `/elections/${id}/results`)).status).toBe(403); // sealed, even for the owner
    expect((await call(owner, "POST", `/elections/${id}/ballot`, { choices: {} })).status).toBe(403); // not a voter

    const vote = await ok(ann.s, "POST", `/elections/${id}/ballot`, { choices: { [rep.id]: { picks: [annC] } } });
    expect((await call(ann.s, "POST", `/elections/${id}/ballot`, { choices: {} })).status).toBe(409);
    expect((await call(ben.s, "POST", `/elections/${id}/ballot`, { choices: { [rep.id]: { picks: [annC, benC] } } })).status).toBe(400);
    await ok(ben.s, "POST", `/elections/${id}/ballot`, { choices: { [rep.id]: { picks: [annC] } } });
    await ok(cat.s, "POST", `/elections/${id}/ballot`, { choices: { [rep.id]: { picks: ["NOTA"] } } });

    const v = await ok(null, "GET", `/verify/${vote.receipt.toLowerCase()}`);
    expect(v).toMatchObject({ intact: true, sealed: false, fingerprint: vote.fingerprint });
    expect(JSON.stringify(v)).not.toContain(annC);
    const dump = JSON.stringify([db.prepare("SELECT * FROM participation").all(), db.prepare("SELECT * FROM audit").all(), db.prepare("SELECT * FROM xp").all()]);
    expect(dump).not.toContain(vote.receipt.replace(/-/g, ""));
    expect(dump).not.toContain(vote.fingerprint);
    expect(db.prepare("PRAGMA table_info(ballots)").all().map((c: any) => c.name)).toEqual(["receipt", "election_id", "choices", "hash"]);

    await go(id, "closed");
    expect((await call(ann.s, "GET", `/elections/${id}/results`)).status).toBe(403);
    await go(id, "published");
    const r = await ok(ann.s, "GET", `/elections/${id}/results`);
    expect(r.positions[0].result.winners).toEqual([annC]);
    expect(r.positions[1].result).toMatchObject({ abstained: 3, winners: [] });
    expect(r).toMatchObject({ ballots: 3, eligible: 3, sealOk: true });
    expect(r.byHour).toBeUndefined();

    // Someone edits the database by hand: the seal and the receipt both notice.
    db.prepare("UPDATE ballots SET choices = replace(choices, ?, ?) WHERE receipt = ?").run(annC, benC, vote.receipt.replace(/-/g, ""));
    expect((await ok(ann.s, "GET", `/elections/${id}/results`)).sealOk).toBe(false);
    expect(await ok(null, "GET", `/verify/${vote.receipt}`)).toMatchObject({ intact: false, sealOk: false });
  });

  it("settles ties and creates run-offs", async () => {
    const [ann, ben] = [await add("ann"), await add("ben")];
    const id = await setup("blank");
    const [p] = (await ok(owner, "GET", `/elections/${id}`)).positions;
    const a = (await ok(owner, "POST", `/positions/${p.id}/candidates`, { user_id: ann.id })).id, b = (await ok(owner, "POST", `/positions/${p.id}/candidates`, { user_id: ben.id })).id;
    await go(id, "voting");
    await ok(ann.s, "POST", `/elections/${id}/ballot`, { choices: { [p.id]: { picks: [a] } } });
    await ok(ben.s, "POST", `/elections/${id}/ballot`, { choices: { [p.id]: { picks: [b] } } });
    await go(id, "closed");
    const run = await ok(owner, "POST", `/positions/${p.id}/runoff`);
    expect((await ok(owner, "GET", `/elections/${run.id}`)).positions[0].candidates).toHaveLength(2);
    expect((await call(owner, "POST", `/positions/${p.id}/tiebreak`, { winners: [a, b], reason: "coin toss" })).status).toBe(400);
    await ok(owner, "POST", `/positions/${p.id}/tiebreak`, { winners: [b], reason: "coin toss" });
    expect((await ok(owner, "GET", `/elections/${id}/results`)).positions[0].result.winners).toEqual([b]);
  });

  it("closes on schedule without waiting for the timer", async () => {
    const ann = await add("ann");
    const id = await setup("blank");
    const [p] = (await ok(owner, "GET", `/elections/${id}`)).positions;
    await ok(owner, "POST", `/positions/${p.id}/candidates`, { name: "Solo" });
    await go(id, "voting");
    db.prepare("UPDATE elections SET closes_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), id);
    expect((await call(ann.s, "POST", `/elections/${id}/ballot`, { choices: {} })).status).toBe(409);
    expect((await ok(owner, "GET", `/elections/${id}`)).phase).toBe("closed");
  });

  it("applies voter and candidate rules, and mixes in the panel", async () => {
    const senior = await add("senior", "voter", { attributes: { year: "3", shift: "1" } });
    const junior = await add("junior", "voter", { attributes: { year: "1", shift: "1" } });
    const judge = await add("judge", "evaluator", { can_vote: false });
    const id = await setup("office-bearers");
    const ps = (await ok(owner, "GET", `/elections/${id}`)).positions;
    await ok(owner, "PATCH", `/positions/${ps[0].id}`, { candidate_rules: [{ field: "year", values: ["3"] }] });
    expect((await call(owner, "POST", `/positions/${ps[0].id}/candidates`, { user_id: junior.id })).status).toBe(400);
    await go(id, "nominations");
    expect((await call(junior.s, "POST", `/positions/${ps[0].id}/nominate`, {})).status).toBe(403);
    const { id: c } = await ok(owner, "POST", `/positions/${ps[0].id}/candidates`, { user_id: senior.id });
    for (const p of ps.slice(1)) await ok(owner, "DELETE", `/positions/${p.id}`);
    await ok(owner, "PATCH", `/elections/${id}`, { voter_rules: [{ field: "year", values: ["3"] }] });
    const [panel] = await ok(judge.s, "GET", "/panel");
    const scores = Object.fromEntries(panel.criteria.map((k: any) => [k.id, 4]));
    expect((await call(judge.s, "PUT", `/candidates/${c}/evaluation`, { scores: { leadership: 4 } })).status).toBe(400);
    await ok(judge.s, "PUT", `/candidates/${c}/evaluation`, { scores });
    await go(id, "voting");
    expect((await call(junior.s, "POST", `/elections/${id}/ballot`, { choices: {} })).status).toBe(403);
    await ok(senior.s, "POST", `/elections/${id}/ballot`, { choices: { [ps[0].id]: { picks: [c] } } });
    await go(id, "closed");
    expect((await ok(owner, "GET", `/elections/${id}/results`)).positions[0].result.rows[0]).toMatchObject({ share: 100, panel: 80, score: 92 });
  });
});

describe("access", () => {
  it("keeps each role to its own tools", async () => {
    const admin = await add("adm", "admin"), officer = await add("off", "officer"), observer = await add("obs", "observer"), voter = await add("vot");
    const ownerId = (await ok(owner, "GET", "/state")).user.id;
    const table: [Session, string, string, any, number][] = [
      [voter.s, "GET", "/people", undefined, 403], [voter.s, "GET", "/audit", undefined, 403], [voter.s, "GET", "/overview", undefined, 403], [voter.s, "GET", "/panel", undefined, 403],
      [voter.s, "POST", "/elections", { template: "blank", title: "Nope" }, 403], [observer.s, "GET", "/audit", undefined, 200], [observer.s, "POST", "/elections", { template: "blank", title: "Nope" }, 403],
      [officer.s, "GET", "/people", undefined, 200], [officer.s, "POST", "/people", { name: "xx", identifier: "xx" }, 403], [officer.s, "PATCH", "/settings", {}, 403],
      [admin.s, "GET", "/backup", undefined, 403], [admin.s, "PATCH", `/people/${admin.id}`, { role: "owner" }, 403], [admin.s, "PATCH", `/people/${voter.id}`, { role: "admin" }, 403],
      [admin.s, "POST", `/people/${ownerId}/reset`, undefined, 403], [admin.s, "PATCH", `/people/${voter.id}`, { role: "officer" }, 200], [owner, "PATCH", `/people/${ownerId}`, { role: "voter" }, 409],
    ];
    for (const [s, m, url, body, want] of table) expect([m, url, (await call(s, m, url, body)).status]).toEqual([m, url, want]);
  });

  it("limits voting codes to voting", async () => {
    const off = await add("off", "officer");
    const [slip] = await ok(owner, "POST", "/people/codes", { ids: [off.id] });
    const s = (await call(null, "POST", "/auth/code", { code: slip.code.toLowerCase().replace(/-/g, " ") })).session!;
    expect((await ok(s, "GET", "/state")).user.via).toBe("code");
    expect((await call(s, "POST", "/elections", { template: "blank", title: "Nope" })).status).toBe(403);
    expect((await call(s, "POST", "/auth/password", { current: PW, next: "another-password" })).status).toBe(403);
    expect(JSON.stringify(db.prepare("SELECT * FROM users").all())).not.toContain(slip.code.replace(/-/g, ""));
  });

  it("blocks requests without the CSRF header, setup after setup, and password guessing", async () => {
    expect((await app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie: owner.cookie } })).statusCode).toBe(403);
    expect((await call(null, "POST", "/setup", { org: "Evil", kind: "class", name: "Mal", email: "m@test.dev", password: PW })).status).toBe(409);
    const codes = [];
    for (let i = 0; i < 9; i++) codes.push((await call(null, "POST", "/auth/login", { login: "o@test.dev", password: "wrong" })).status);
    expect(codes).toEqual([...Array(8).fill(401), 429]);
  });

  it("holds new sign-ups for approval", async () => {
    const body = { name: "Newt", email: "n@test.dev", password: PW };
    expect((await call(null, "POST", "/auth/register", body)).status).toBe(403);
    await ok(owner, "PATCH", "/settings", { registration: "approval" });
    await ok(null, "POST", "/auth/register", body);
    expect((await call(null, "POST", "/auth/login", { login: body.email, password: PW })).status).toBe(403);
    const p = (await ok(owner, "GET", "/people")).find((x: any) => x.name === "Newt");
    await ok(owner, "PATCH", `/people/${p.id}`, { status: "active" });
    expect((await call(null, "POST", "/auth/login", { login: body.email, password: PW })).status).toBe(200);
  });

  it("only stores real pictures", async () => {
    expect((await call(owner, "POST", "/uploads", { data: Buffer.from("<svg onload=alert(1)>").toString("base64") })).status).toBe(400);
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(20)]);
    expect((await ok(owner, "POST", "/uploads", { data: png.toString("base64") })).url).toMatch(/^\/uploads\/.+\.png$/);
  });
});

describe("records", () => {
  it("imports people from a spreadsheet and reports bad rows", async () => {
    const r = await ok(owner, "POST", "/people/import", { rows: [{ name: "Ann", identifier: "1", department: "Red", year: "2" }, { name: "Ann B", identifier: "1", year: "3" }, { name: "", identifier: "2" }, { name: "No key" }] });
    expect(r).toMatchObject({ created: 1, updated: 1, errorCount: 2 });
    expect((await ok(owner, "GET", "/people")).find((p: any) => p.identifier === "1")).toMatchObject({ name: "Ann B", department: "Red", attributes: { year: "3" } });
  });
  it("detects edits to the audit log", async () => {
    await setup();
    expect(verifyAudit(db).ok).toBe(true);
    db.prepare("UPDATE audit SET actor = 'Someone else' WHERE seq = 2").run();
    expect(verifyAudit(db)).toMatchObject({ ok: false, brokenAt: 2 });
  });
  it("brings over data from the old dashboard", async () => {
    const base = { email: "", shift: "1", department: "IT", year: 3, position: "Chairman" };
    const r = await ok(owner, "POST", "/import-legacy", { users: [], candidates: [{ id: 1, name: "Old One", regNo: "77", ...base }, { id: 2, name: "Old One", regNo: "77", ...base }], ratings: [{ id: "r", candidateId: 2, interviewer: "Judge", scores: { leadership: 5 }, remarks: "", ratedAt: "2025-01-01" }] });
    expect(r).toMatchObject({ candidates: 1, ratings: 1 });
  });
  it("downloads a working backup", async () => {
    const r = await app.inject({ method: "GET", url: "/api/backup", headers: { cookie: owner.cookie } });
    expect(r.rawPayload.subarray(0, 15).toString()).toBe("SQLite format 3");
  });
});
