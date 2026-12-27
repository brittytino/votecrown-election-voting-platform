import { mkdirSync } from "node:fs";
import path from "node:path";
import { hashPassword } from "./auth";
import { audit, openDb, randomCode, verifyAudit, type UserRow } from "./db";
import { seedDemo } from "./demo";

const dataDir = path.resolve(process.env.DATA_DIR ?? "data");
mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, "votecrown.db"));
const [cmd, arg] = process.argv.slice(2);

try {
  if (cmd === "seed-demo") {
    await seedDemo(db);
    console.log("Demo loaded. Every account uses the password: votecrown-demo\n  owner@demo.test  officer@demo.test  evaluator1@demo.test  observer@demo.test  voter@demo.test");
  } else if (cmd === "reset-password" && arg) {
    const u = db.prepare("SELECT * FROM users WHERE email = ? OR identifier = ?").get(arg, arg) as UserRow | undefined;
    if (!u) throw new Error(`Nobody here has the email or ID "${arg}".`);
    const pw = randomCode(3);
    db.prepare("UPDATE users SET password_hash = ?, must_change = 1, status = 'active' WHERE id = ?").run(await hashPassword(pw), u.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
    audit(db, null, "person.password_reset", u.name, { from: "command line" });
    console.log(`New password for ${u.name}: ${pw}`);
  } else if (cmd === "backup") {
    const file = path.resolve(arg ?? path.join(dataDir, `backup-${new Date().toISOString().replace(/[:.]/g, "-")}.db`));
    await db.backup(file);
    console.log(`Saved ${file}`);
  } else if (cmd === "verify-audit") {
    const r = verifyAudit(db);
    console.log(r.ok ? `Audit log is intact (${r.entries} entries).` : `Audit log is broken at entry ${r.brokenAt}.`);
    if (!r.ok) process.exitCode = 1;
  } else {
    console.log("Commands:\n  seed-demo                     fill an empty server with made-up data\n  reset-password <email or ID>  set a temporary password\n  backup [file]                 save a copy of the database\n  verify-audit                  check the audit log for tampering");
    if (cmd) process.exitCode = 1;
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  db.close();
}
