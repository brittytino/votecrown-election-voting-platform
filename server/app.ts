import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import statics from "@fastify/static";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ZodError } from "zod";
import { makeGuard, Throttle } from "./auth";
import type { DB } from "./db";
import { accountRoutes } from "./routes-account";
import { electionRoutes } from "./routes-elections";
import { adminRoutes } from "./routes-admin";

export interface Ctx { db: DB; dataDir: string; guard: ReturnType<typeof makeGuard>; throttle: Throttle }
export interface AppOptions { db: DB; dataDir: string; webDir?: string; trustProxy?: boolean; logger?: boolean }

export async function buildApp({ db, dataDir, webDir, trustProxy = false, logger = false }: AppOptions): Promise<FastifyInstance> {
  // Request logging stays off: access logs hold IP addresses and times, which could tie a person to a ballot.
  const app = Fastify({ logger: logger ? { level: "warn" } : false, trustProxy, bodyLimit: 1_000_000 });
  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: { useDefaults: false, directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:", "blob:"], fontSrc: ["'self'", "data:"],
      connectSrc: ["'self'"], workerSrc: ["'self'", "blob:"], objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'none'"], formAction: ["'self'"],
    } },
    strictTransportSecurity: false, // set by the reverse proxy; plain-HTTP classroom LANs must keep working
    crossOriginOpenerPolicy: false, originAgentCluster: false, crossOriginEmbedderPolicy: false,
  });

  app.addHook("onRequest", async (req, reply) => {
    if (!req.url.startsWith("/api/")) return;
    reply.header("cache-control", "no-store");
    // Browsers never send a custom header cross-site without CORS approval, so this blocks CSRF.
    if (!["GET", "HEAD"].includes(req.method) && req.headers["x-votecrown"] !== "1") return reply.code(403).send({ error: "Missing request header." });
  });
  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof ZodError) {
      const i = err.issues[0];
      return reply.code(400).send({ error: i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message });
    }
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") return reply.code(409).send({ error: "Someone already uses that email or ID." });
    const code = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (code === 500) console.error(err);
    return reply.code(code).send({ error: code === 500 ? "Something broke on the server. Check its log for details." : err.message });
  });

  const uploads = path.join(dataDir, "uploads");
  mkdirSync(uploads, { recursive: true });
  const ctx: Ctx = { db, dataDir, guard: makeGuard(db), throttle: new Throttle() };
  accountRoutes(app, ctx);
  electionRoutes(app, ctx);
  adminRoutes(app, ctx);
  app.get("/api/health", async () => { db.prepare("SELECT 1").get(); return { ok: true }; });

  await app.register(statics, { root: uploads, prefix: "/uploads/", index: false, maxAge: "30d", immutable: true });
  const web = webDir && existsSync(path.join(webDir, "index.html")) ? webDir : null;
  if (web) {
    await app.register(statics, { root: web, prefix: "/", decorateReply: false, wildcard: false, cacheControl: false, setHeaders: (res, p) => {
      res.header("cache-control", p.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache");
    } });
  }
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith("/api/") || req.url.startsWith("/uploads/") || req.url.startsWith("/assets/") || !web || req.method !== "GET") return reply.code(404).send({ error: "Not found." });
    return reply.header("cache-control", "no-cache").sendFile("index.html", web);
  });
  return app;
}
