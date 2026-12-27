import Database from "better-sqlite3";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DEFAULT_CRITERIA, defaultPawn, type OrgSettings, type Role } from "../shared/types";

export type DB = Database.Database;
export const uid = () => randomUUID();
export const now = () => new Date().toISOString();
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no 0/O, 1/I/L, U
export const randomCode = (groups: number, size = 4) =>
  Array.from({ length: groups }, () => {
    let s = "";
    while (s.length < size) for (const b of randomBytes(size)) if (b < 240 && s.length < size) s += ALPHABET[b % 30];
    return s;
  }).join("-");
export const normalCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export interface UserRow {
  id: string; name: string; email: string | null; identifier: string | null; department: string; attributes: string; role: Role;
  status: "active" | "pending" | "disabled"; can_vote: number; password_hash: string | null; code_hash: string | null;
  must_change: number; pawn: string; photo: string | null; created_at: string;
}

const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE COLLATE NOCASE, identifier TEXT UNIQUE COLLATE NOCASE,
    department TEXT NOT NULL DEFAULT '', attributes TEXT NOT NULL DEFAULT '{}', role TEXT NOT NULL DEFAULT 'voter',
    status TEXT NOT NULL DEFAULT 'active', can_vote INTEGER NOT NULL DEFAULT 1, password_hash TEXT, code_hash TEXT UNIQUE,
    must_change INTEGER NOT NULL DEFAULT 0, pawn TEXT NOT NULL, photo TEXT, created_at TEXT NOT NULL);
  CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, via TEXT NOT NULL);
  CREATE TABLE elections (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', template TEXT NOT NULL DEFAULT 'blank', phase TEXT NOT NULL DEFAULT 'draft',
    opens_at TEXT, closes_at TEXT, live_results INTEGER NOT NULL DEFAULT 0, public_page INTEGER NOT NULL DEFAULT 0,
    nomination TEXT NOT NULL DEFAULT 'open', qa INTEGER NOT NULL DEFAULT 1, shuffle INTEGER NOT NULL DEFAULT 1, quorum INTEGER NOT NULL DEFAULT 0,
    voter_rules TEXT NOT NULL DEFAULT '[]', panel INTEGER NOT NULL DEFAULT 0, criteria TEXT NOT NULL, seal TEXT, parent_id TEXT, created_by TEXT, created_at TEXT NOT NULL);
  CREATE TABLE positions (
    id TEXT PRIMARY KEY, election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    seats INTEGER NOT NULL DEFAULT 1, method TEXT NOT NULL DEFAULT 'plurality', config TEXT NOT NULL DEFAULT '{}',
    voter_rules TEXT NOT NULL DEFAULT '[]', candidate_rules TEXT NOT NULL DEFAULT '[]', sort INTEGER NOT NULL DEFAULT 0, tiebreak TEXT);
  CREATE TABLE candidates (
    id TEXT PRIMARY KEY, position_id TEXT NOT NULL REFERENCES positions(id) ON DELETE CASCADE, user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL, tagline TEXT NOT NULL DEFAULT '', manifesto TEXT NOT NULL DEFAULT '', symbol TEXT NOT NULL, pawn TEXT NOT NULL, photo TEXT,
    status TEXT NOT NULL DEFAULT 'pending', reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, UNIQUE(position_id, user_id));
  -- Who voted and what was voted are kept apart on purpose. ballots has no user, no time and no
  -- insertion order (WITHOUT ROWID, random key), so the two tables cannot be joined back together.
  CREATE TABLE participation (election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE, user_id TEXT NOT NULL, voted_at TEXT NOT NULL, PRIMARY KEY (election_id, user_id)) WITHOUT ROWID;
  CREATE TABLE ballots (receipt TEXT PRIMARY KEY, election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE, choices TEXT NOT NULL, hash TEXT NOT NULL) WITHOUT ROWID;
  CREATE INDEX ballots_by_election ON ballots(election_id);
  CREATE TABLE evaluations (
    candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, evaluator_id TEXT NOT NULL, evaluator_name TEXT NOT NULL,
    scores TEXT NOT NULL, remarks TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, PRIMARY KEY (candidate_id, evaluator_id));
  CREATE TABLE questions (id TEXT PRIMARY KEY, election_id TEXT NOT NULL REFERENCES elections(id) ON DELETE CASCADE, user_id TEXT, author TEXT NOT NULL, body TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE answers (question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE, candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (question_id, candidate_id));
  CREATE TABLE upvotes (question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE, user_id TEXT NOT NULL, PRIMARY KEY (question_id, user_id));
  CREATE TABLE announcements (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', author TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE xp (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY (user_id, kind, ref)) WITHOUT ROWID;
  CREATE TABLE audit (seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor_id TEXT, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
  `,
];

export function openDb(file: string): DB {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.pragma("secure_delete = ON");
  const version = db.pragma("user_version", { simple: true }) as number;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.transaction(() => { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); })();
  }
  return db;
}

const DEFAULT_ORG: OrgSettings = { name: "My organisation", kind: "institution", motto: "", logo: null, registration: "off", gamification: true, publicPortal: true };
export const getOrg = (db: DB): OrgSettings => {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'org'").get() as { value: string } | undefined;
  return { ...DEFAULT_ORG, ...(row ? JSON.parse(row.value) : {}) };
};
export const setOrg = (db: DB, patch: Partial<OrgSettings>) =>
  db.prepare("INSERT INTO settings VALUES ('org', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify({ ...getOrg(db), ...patch }));

type Actor = { id: string; name: string } | null;
const auditHash = (prev: string, r: { at: string; actor_id: string | null; actor: string; action: string; target: string; detail: string }) =>
  sha256([prev, r.at, r.actor_id ?? "", r.actor, r.action, r.target, r.detail].map((x) => JSON.stringify(x)).join("|"));

export function audit(db: DB, actor: Actor, action: string, target: string, detail: Record<string, unknown> = {}) {
  const prev = (db.prepare("SELECT hash FROM audit ORDER BY seq DESC LIMIT 1").get() as { hash: string } | undefined)?.hash ?? "start";
  const r = { at: now(), actor_id: actor?.id ?? null, actor: actor?.name ?? "System", action, target, detail: JSON.stringify(detail) };
  db.prepare("INSERT INTO audit (at, actor_id, actor, action, target, detail, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?)")
    .run(r.at, r.actor_id, r.actor, r.action, r.target, r.detail, prev, auditHash(prev, r));
}
export function verifyAudit(db: DB): { ok: boolean; entries: number; brokenAt: number | null; head: string } {
  let prev = "start", entries = 0;
  for (const r of db.prepare("SELECT * FROM audit ORDER BY seq").iterate() as Iterable<any>) {
    entries++;
    if (r.prev_hash !== prev || r.hash !== auditHash(prev, r)) return { ok: false, entries, brokenAt: r.seq, head: prev };
    prev = r.hash;
  }
  return { ok: true, entries, brokenAt: null, head: prev };
}

export interface NewUser { name: string; email?: string | null; identifier?: string | null; department?: string; attributes?: Record<string, string>; role?: Role; status?: UserRow["status"]; can_vote?: boolean; password_hash?: string | null; must_change?: boolean }
export function insertUser(db: DB, u: NewUser): string {
  const id = uid();
  const role = u.role ?? "voter";
  db.prepare(`INSERT INTO users (id, name, email, identifier, department, attributes, role, status, can_vote, password_hash, must_change, pawn, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, u.name, u.email || null, u.identifier || null, u.department ?? "", JSON.stringify(u.attributes ?? {}), role, u.status ?? "active", (u.can_vote ?? true) ? 1 : 0,
      u.password_hash ?? null, u.must_change ? 1 : 0, JSON.stringify(defaultPawn(id)), now());
  return id;
}
export const defaultCriteria = () => JSON.stringify(DEFAULT_CRITERIA);
