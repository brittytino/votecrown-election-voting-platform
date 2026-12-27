import { mkdirSync } from "node:fs";
import path from "node:path";
import { buildApp } from "./app";
import { openDb } from "./db";
import { syncPhases } from "./elections";

const dataDir = path.resolve(process.env.DATA_DIR ?? "data");
mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, "votecrown.db"));
const app = await buildApp({ db, dataDir, webDir: path.resolve(process.env.WEB_DIR ?? "dist"), trustProxy: process.env.TRUST_PROXY === "true", logger: true });

const timer = setInterval(() => { try { syncPhases(db); } catch (e) { console.error(e); } }, 15_000);
const port = Number(process.env.PORT ?? 3000);
await app.listen({ port, host: process.env.HOST ?? "0.0.0.0" });
console.log(`VoteCrown is running at http://localhost:${port} (data in ${dataDir})`);

for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, async () => { clearInterval(timer); await app.close(); db.close(); process.exit(0); });
