import { hashPassword } from "./auth";
import { audit, defaultCriteria, insertUser, normalCode, now, randomCode, setOrg, uid, type DB, type UserRow } from "./db";
import { ballotHash, eligibleVoters, getCandidates, getElection, getPositions, matches, setPhase } from "./elections";
import { defaultPawn, NOTA, SYMBOLS, type Choice, type Method, type PositionConfig, type Rule } from "../shared/types";

// Everyone here is made up.
const STARS = ["Tino", "Allan", "Axel", "Rakshith", "Sharley"];
const FIRST = ["Asha", ...STARS, "Bilal", "Chitra", "Dev", "Esha", "Farid", "Gita", "Hari", "Isla", "Jonas", "Kavya", "Leo", "Meera", "Nikhil", "Omar", "Priya", "Quinn", "Rohan", "Sana", "Tara", "Uma", "Vikram", "Wren", "Yusuf", "Zoya"];
const LAST = ["Rao", "Mensah", "Pillai", "Costa", "Iyer", "Novak", "Das", "Okafor", "Lind", "Menon", "Haddad", "Bose"];
const DEPTS = ["Events", "Outreach", "Operations", "Youth"];
const PITCH = [
  ["Open doors until nine", "Our space closes at five, right when most of us finish for the day. I'll run a volunteer rota that keeps it open until nine on weekdays.\n\nI've already spoken to eleven people who would each take one evening a month.\n\nI'll post the budget on the noticeboard every quarter."],
  ["A workshop every fortnight", "Last year we held four workshops. I want eighteen, taught by members, with topics picked by a vote.\n\nFirst up: fixing your own bike, then speaking in public."],
  ["Every voice on the agenda", "I'll hold an open half hour before each committee meeting. Bring anything.\n\nMinutes go out within two days, in plain language, with the name of whoever is responsible for each action."],
  ["Newcomers meet mentors", "I'll pair every newcomer with a mentor from their own team in week one.\n\nWe'll check in after a month and swap any pairs that aren't working."],
  ["Fix the small things first", "Broken chairs, missing adaptors, the projector that only works on Tuesdays. I'll keep a public list and clear it month by month."],
];

export async function seedDemo(db: DB) {
  if (db.prepare("SELECT 1 FROM users").get()) throw new Error("This database already has people in it. The demo only loads into an empty one.");
  const hash = await hashPassword("votecrown-demo");
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  db.transaction(() => {
    setOrg(db, { name: "Riverbank Community", kind: "organization", motto: "Run by the people in it" });
    const staff = (name: string, email: string, role: any) => insertUser(db, { name, email, role, password_hash: hash, can_vote: false });
    const owner = { id: staff("Noor Example", "owner@demo.test", "owner"), name: "Noor Example" };
    staff("Ade Example", "officer@demo.test", "officer");
    const judges = ["Mira Example", "Tomas Example"].map((n, i) => ({ name: n, id: staff(n, `evaluator${i + 1}@demo.test`, "evaluator") }));
    staff("Lena Example", "observer@demo.test", "observer");
    const people: string[] = [];
    for (let i = 0; i < 64; i++) {
      const first = FIRST[i % FIRST.length], last = LAST[(i * 5 + Math.floor(i / FIRST.length) * 2) % LAST.length], id = `RB${1001 + i}`;
      people.push(insertUser(db, { name: i > 0 && i <= STARS.length ? first : `${first} ${last}`, email: i === 0 ? "voter@demo.test" : `${id.toLowerCase()}@demo.test`, identifier: id, department: DEPTS[i % 4], attributes: { membership: i % 3 === 2 ? "Associate" : "Full" }, password_hash: hash }));
    }
    const row = (id: string) => db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow;

    const election = (title: string, description: string, o: { panel?: boolean; closes?: number; quorum?: number }, positions: { title: string; method?: Method; seats?: number; config?: PositionConfig; rules?: Rule[]; stars?: boolean; n: number }[]) => {
      const id = uid();
      db.prepare("INSERT INTO elections (id, title, description, template, public_page, panel, quorum, criteria, closes_at, created_by, created_at) VALUES (?,?,?,?,1,?,?,?,?,?,?)")
        .run(id, title, description, "blank", o.panel ? 1 : 0, o.quorum ?? 0, defaultCriteria(), o.closes ? new Date(Date.now() + o.closes * 3600_000).toISOString() : null, owner.id, now());
      positions.forEach((p, sort) => {
        const pid = uid();
        db.prepare("INSERT INTO positions (id, election_id, title, seats, method, config, candidate_rules, sort) VALUES (?,?,?,?,?,?,?,?)").run(pid, id, p.title, p.seats ?? 1, p.method ?? "plurality", JSON.stringify(p.config ?? {}), JSON.stringify(p.rules ?? []), sort);
        const pool = (p.stars ? people.slice(1, 1 + STARS.length) : people.slice(1 + STARS.length)).filter((x) => matches(row(x), p.rules ?? [])).sort(() => rnd() - 0.5).slice(0, p.n);
        pool.forEach((x, i) => {
          const u = row(x), cid = uid(), [tagline, manifesto] = PITCH[(i + sort) % PITCH.length];
          const pawn = { ...defaultPawn(cid + i), color: (["marigold", "tomato", "leaf", "sky", "rose", "teal"] as const)[(i + sort * 2) % 6], hat: (["none", "cap", "beanie", "grad", "headband", "party"] as const)[(i * 2 + sort) % 6] };
          db.prepare("INSERT INTO candidates (id, position_id, user_id, name, tagline, manifesto, symbol, pawn, status, created_at) VALUES (?,?,?,?,?,?,?,?,'approved',?)").run(cid, pid, x, u.name, tagline, manifesto, SYMBOLS[(sort * 5 + i) % SYMBOLS.length], JSON.stringify(pawn), now());
        });
      });
      return id;
    };
    const vote = (eid: string, share: number) => {
      const e = getElection(db, eid), cs = getCandidates(db, eid);
      for (const v of eligibleVoters(db, e)) {
        if (v.id === people[0] && share < 0.6) continue;
        if (rnd() > share) continue;
        const choices: Record<string, Choice | null> = {};
        for (const p of getPositions(db, eid)) {
          const ids = cs.filter((c) => c.position_id === p.id).map((c) => c.id);
          // Lean towards the earlier candidates so the demo has clear winners.
          const order = ids.map((id, i) => ({ id, w: rnd() + (ids.length - i) * 0.12 })).sort((a, b) => b.w - a.w).map((x) => x.id);
          choices[p.id] = p.method === "ranked" || p.method === "borda" ? { ranking: order.slice(0, 1 + Math.floor(rnd() * order.length)) }
            : p.method === "score" ? { scores: Object.fromEntries(ids.map((id, i) => [id, Math.min(5, Math.floor(rnd() * 4) + (i === 0 ? 2 : 1))])) }
            : p.method === "points" ? { points: Object.fromEntries(order.slice(0, 3).map((id, i) => [id, [5, 3, 2][i]])) }
            : p.method === "approval" ? { picks: order.slice(0, 1 + Math.floor(rnd() * 3)) }
            : { picks: p.config.nota && rnd() < 0.05 ? [NOTA] : order.slice(0, 1) };
        }
        const receipt = normalCode(randomCode(4)), body = JSON.stringify(choices);
        db.prepare("INSERT INTO participation VALUES (?,?,?)").run(eid, v.id, new Date(Date.now() - rnd() * 8 * 3600_000).toISOString());
        db.prepare("INSERT INTO ballots VALUES (?,?,?,?)").run(receipt, eid, body, ballotHash(receipt, body));
        db.prepare("INSERT OR IGNORE INTO xp VALUES (?,?,?,?)").run(v.id, "vote", eid, 50);
      }
    };
    const to = (id: string, ...phases: any[]) => phases.forEach((p) => setPhase(db, getElection(db, id), p, owner));

    const past = election("Community board 2026", "Ranked ballots for the chair, approval for three board seats.", { quorum: 50 }, [{ title: "Chair", method: "ranked", stars: true, n: 5 }, { title: "Board members", method: "approval", seats: 3, n: 6 }, { title: "Treasurer", config: { nota: true }, n: 3 }]);
    to(past, "campaign", "voting"); vote(past, 0.82); to(past, "closed", "published");

    const award = election("Volunteer of the year", "Ten points each. Share them out however you like.", {}, [{ title: "Volunteer of the year", method: "points", config: { budget: 10 }, n: 5 }]);
    to(award, "campaign", "voting"); vote(award, 0.7); to(award, "closed", "published");

    const live = election("Team representatives", "Pick the people who will speak for your team. Voting takes about two minutes.", { closes: 30 }, [{ title: "Team representative", config: { nota: true }, stars: true, n: 5 }, { title: "Deputy representative", method: "ranked", n: 3 }]);
    to(live, "campaign", "voting"); vote(live, 0.45);

    const full: Rule[] = [{ field: "membership", values: ["Full"] }], config = { panelWeight: 40 };
    const board = election("Office bearers", "Interviews count for 40% and the members' vote for 60%.", { panel: true }, [
      { title: "Chairperson", config, rules: full, n: 3 }, { title: "Vice chairperson", config, rules: full, n: 2 },
      { title: "Secretary", config, n: 3 }, { title: "Joint secretary", config, n: 3 }]);
    to(board, "campaign");
    const criteria = getElection(db, board).criteria;
    getCandidates(db, board).slice(0, 5).forEach((c) => db.prepare("INSERT INTO evaluations VALUES (?,?,?,?,?,?)").run(c.id, judges[0].id, judges[0].name, JSON.stringify(Object.fromEntries(criteria.map((k) => [k.id, 2 + Math.floor(rnd() * 4)]))), "Clear plan. Ask about time commitments.", now()));
    getCandidates(db, board).slice(0, 2).forEach((c, i) => {
      const q = uid();
      db.prepare("INSERT INTO questions (id, election_id, user_id, author, body, created_at) VALUES (?,?,?,?,?,?)").run(q, board, people[5 + i], row(people[5 + i]).name, ["How will you make sure new members get heard?", "What's the first thing you would change about workshops?"][i], now());
      db.prepare("INSERT INTO answers VALUES (?,?,?,?)").run(q, c.id, "I'd start with a short monthly survey and publish what we changed because of it.", now());
      for (let k = 0; k < 6 - i * 3; k++) db.prepare("INSERT INTO upvotes VALUES (?,?)").run(q, people[10 + k]);
    });

    const noms = election("Summer festival crew leads", "Three crews, three leads. Put yourself forward.", {}, [{ title: "Logistics lead", method: "score", config: { scoreMax: 5 }, n: 2 }, { title: "Sponsorship lead", method: "score", config: { scoreMax: 5 }, n: 1 }]);
    to(noms, "nominations");
    const waiting = getCandidates(db, noms)[0];
    db.prepare("UPDATE candidates SET status = 'pending' WHERE id = ?").run(waiting.id);

    db.prepare("INSERT INTO announcements VALUES (?,?,?,?,?)").run(uid(), "Voting is open for team representatives", "Polls close tomorrow evening. If you lost your slip, ask at the front desk.", owner.name, now());
    audit(db, owner, "server.demo_loaded", "Demo data");
  })();
}
