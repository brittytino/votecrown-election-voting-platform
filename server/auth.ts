import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { can, type Perm } from "../shared/types";
import { sha256, type DB, type UserRow } from "./db";

export class HttpError extends Error { constructor(public statusCode: number, message: string) { super(message); } }
export const fail = (code: number, message: string): never => { throw new HttpError(code, message); };

const N = 2 ** 15;
const derive = (pw: string, salt: Buffer, n: number) =>
  new Promise<Buffer>((ok, no) => scrypt(pw.normalize("NFKC"), salt, 32, { N: n, r: 8, p: 1, maxmem: 128 * n * 8 * 2 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString("base64")}$${(await derive(pw, salt, N)).toString("base64")}`;
}
const DUMMY = `scrypt$${N}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(32).toString("base64")}`;
/** Always does the full work, so a missing account takes as long as a wrong password. */
export async function checkPassword(pw: string, stored: string | null | undefined) {
  const [, n, salt, key] = (stored ?? DUMMY).split("$");
  const want = Buffer.from(key, "base64");
  return timingSafeEqual(await derive(pw, Buffer.from(salt, "base64"), Number(n)), want) && !!stored;
}

export const COOKIE = "votecrown";
export function startSession(db: DB, req: FastifyRequest, reply: FastifyReply, userId: string, via: "password" | "code") {
  const token = randomBytes(32).toString("base64url");
  const seconds = via === "code" ? 30 * 60 : 7 * 24 * 3600;
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions VALUES (?,?,?,?)").run(sha256(token), userId, new Date(Date.now() + seconds * 1000).toISOString(), via);
  reply.setCookie(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", secure: req.protocol === "https", maxAge: seconds });
}
export function endSession(db: DB, req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE];
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  reply.clearCookie(COOKIE, { path: "/" });
}
export function currentUser(db: DB, req: FastifyRequest): (UserRow & { via: string }) | null {
  const token = req.cookies[COOKIE];
  if (!token) return null;
  return (db.prepare("SELECT u.*, s.via FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'")
    .get(sha256(token), new Date().toISOString()) as any) ?? null;
}

/** Counts failures only, so a classroom behind one IP address is never locked out by successful sign-ins. */
export class Throttle {
  private hits = new Map<string, { n: number; until: number }>();
  check(key: string, max: number) {
    const h = this.hits.get(key);
    if (h && h.until > Date.now() && h.n >= max) fail(429, "Too many wrong attempts. Wait a few minutes and try again.");
  }
  miss(key: string, windowMs = 10 * 60_000) {
    const t = Date.now();
    if (this.hits.size > 20_000) for (const [k, v] of this.hits) if (v.until < t) this.hits.delete(k);
    const h = this.hits.get(key);
    if (h && h.until > t) h.n++;
    else this.hits.set(key, { n: 1, until: t + windowMs });
  }
}

export type Guard = { user: (req: FastifyRequest) => UserRow & { via: string }; perm: (req: FastifyRequest, p: Perm) => UserRow };
export const makeGuard = (db: DB): Guard => {
  const user = (req: FastifyRequest) => {
    const u = currentUser(db, req) ?? fail(401, "Please sign in.");
    if (u.must_change && !req.url.startsWith("/api/auth/")) fail(403, "Choose a new password first.");
    return u;
  };
  return {
    user,
    perm: (req, p) => {
      const u = user(req);
      if (!can(u.role, p)) fail(403, "Your role doesn't allow that.");
      // A voting code is a printed slip, not a password. It never unlocks staff tools.
      if (u.via === "code") fail(403, "Sign in with your password to use staff tools.");
      return u;
    },
  };
};
