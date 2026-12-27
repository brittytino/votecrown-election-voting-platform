import { describe, expect, it } from "vitest";
import { tally, validateChoice } from "../shared/tally";
import { NOTA, type Choice, type Method, type PositionConfig } from "../shared/types";

const run = (method: Method, candidates: string[], choices: (Choice | null)[], seats = 1, config: PositionConfig = {}, extra = {}) => tally({ method, seats, config, candidates, choices, ...extra });
const times = <T,>(n: number, v: T) => Array.from({ length: n }, () => v);
const pick = (...picks: string[]): Choice => ({ picks });
const rank = (s: string): Choice => ({ ranking: s.split("") });

describe("plurality", () => {
  it("elects the most votes and counts abstentions apart", () => {
    const r = run("plurality", ["A", "B"], [...times(3, pick("A")), pick("B"), null]);
    expect(r.winners).toEqual(["A"]);
    expect([r.ballots, r.valid, r.abstained]).toEqual([5, 4, 1]);
    expect(r.rows[0].share).toBe(75);
  });
  it("declares a tie, then respects the officer's decision", () => {
    const votes = [pick("A"), pick("B"), pick("A"), pick("B"), pick("C")];
    expect(run("plurality", ["A", "B", "C"], votes)).toMatchObject({ winners: [], tie: { ids: ["A", "B"], seats: 1 } });
    expect(run("plurality", ["A", "B", "C"], votes, 1, {}, { tiebreak: ["B"] })).toMatchObject({ winners: ["B"], tie: null });
    expect(run("plurality", ["A", "B", "C"], votes, 1, {}, { tiebreak: ["C"] }).tie).not.toBeNull();
  });
  it("only ties the last seat when the first is clear", () => {
    const r = run("plurality", ["A", "B", "C"], [pick("A", "B"), pick("A", "C")], 2);
    expect(r).toMatchObject({ winners: ["A"], tie: { ids: ["B", "C"], seats: 1 } });
  });
  it("elects nobody when none of the above leads, or nobody voted", () => {
    expect(run("plurality", ["A", "B"], [pick(NOTA), pick(NOTA), pick("A")], 1, { nota: true })).toMatchObject({ winners: [], notaWon: true, notaVotes: 2 });
    expect(run("plurality", ["A", "B"], [])).toMatchObject({ winners: [], tie: null });
  });
  it("blends in the panel score", () => {
    const r = run("plurality", ["A", "B"], [...times(6, pick("A")), ...times(4, pick("B"))], 1, { panelWeight: 50 }, { panel: { A: 40, B: 90 } });
    expect(r.winners).toEqual(["B"]);
    expect(r.rows.map((x) => x.score)).toEqual([65, 50]);
  });
});

describe("other methods", () => {
  it("approval", () => expect(run("approval", ["A", "B", "C"], [pick("A", "B"), pick("B"), pick("B", "C")]).rows[0]).toMatchObject({ id: "B", votes: 3, share: 100 }));
  it("borda rewards broad support", () => {
    const r = run("borda", ["A", "B", "C"], [...times(3, rank("ABC")), ...times(2, rank("BCA"))]);
    expect(r.winners).toEqual(["B"]); // A = 6, B = 7, C = 2
    expect(r.rows.map((x) => x.votes)).toEqual([7, 6, 2]);
  });
  it("score", () => expect(run("score", ["A", "B"], [{ scores: { A: 5, B: 3 } }, { scores: { A: 1, B: 4 } }]).winners).toEqual(["B"]));
  it("points", () => expect(run("points", ["A", "B"], [{ points: { A: 10 } }, { points: { A: 1, B: 9 } }]).rows.map((r) => Math.round(r.share))).toEqual([55, 45]));
  it("yes/no needs more yes than no", () => {
    expect(run("yesno", ["A"], [{ yesno: { A: "yes" } }, { yesno: { A: "no" } }]).winners).toEqual([]);
    expect(run("yesno", ["A"], [{ yesno: { A: "yes" } }]).winners).toEqual(["A"]);
  });
  it("panel uses interview scores only", () => expect(run("panel", ["A", "B"], [], 1, {}, { panel: { A: 60, B: 80 } }).winners).toEqual(["B"]));
});

describe("ranked choice", () => {
  it("transfers votes from the last placed candidate", () => {
    const r = run("ranked", ["A", "B", "C"], [...times(4, rank("A")), ...times(3, rank("BC")), ...times(2, rank("CB"))]);
    expect(r.winners).toEqual(["B"]);
    expect(r.rounds).toHaveLength(2);
    expect(r.rounds![1].counts).toEqual({ A: 4, B: 5 });
  });
  it("declares a final tie", () => {
    const votes = [rank("A"), rank("B")];
    expect(run("ranked", ["A", "B"], votes)).toMatchObject({ winners: [], tie: { seats: 1 } });
    expect(run("ranked", ["A", "B"], votes, 1, {}, { tiebreak: ["A"] }).winners).toEqual(["A"]);
  });
  it("fills several seats in proportion, moving surplus votes on (Wikipedia's STV food example)", () => {
    const r = run("ranked", ["O", "P", "C", "S", "H"], [...times(4, rank("O")), ...times(2, rank("PO")), ...times(8, rank("CS")), ...times(4, rank("CH")), rank("S"), rank("H")], 3);
    expect(r.quota).toBe(6);
    expect(new Set(r.winners)).toEqual(new Set(["C", "O", "S"]));
    expect(r.rounds![1].counts.S).toBeCloseTo(5);
    expect(r.rounds![1].counts.H).toBeCloseTo(3);
  });
  it("never elects more than the seats, and accounts for every vote", () => {
    let s = 11; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let t = 0; t < 300; t++) {
      const ids = "ABCDEF".slice(0, 2 + Math.floor(rnd() * 5)).split(""), seats = 1 + Math.floor(rnd() * 3), n = Math.floor(rnd() * 30);
      const votes = Array.from({ length: n }, () => ({ ranking: [...ids].sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * ids.length)) }));
      const r = run("ranked", ids, votes, seats);
      expect(r.winners.length + (r.tie?.seats ?? 0)).toBeLessThanOrEqual(seats);
      expect(new Set(r.winners).size).toBe(r.winners.length);
      let kept = 0;
      for (const round of r.rounds!) {
        expect(Object.values(round.counts).reduce((a, b) => a + b, 0) + round.exhausted + kept).toBeCloseTo(n, 4);
        kept += round.elected.filter((id) => round.counts[id] >= r.quota! - 1e-6).length * r.quota!;
      }
    }
  });
});

describe("ballot checks", () => {
  const bad = (m: Method, raw: unknown, seats = 1, c: PositionConfig = {}) => expect(() => validateChoice(m, seats, c, ["A", "B", "C"], raw)).toThrow();
  it("rejects stuffed or malformed ballots", () => {
    bad("plurality", { picks: ["A", "B"] });
    bad("plurality", { picks: ["A", "A"] }, 2);
    bad("plurality", { picks: ["X"] });
    bad("plurality", { picks: [NOTA] });
    bad("plurality", { picks: [NOTA, "A"] }, 2, { nota: true });
    bad("ranked", { ranking: ["A", "A"] });
    bad("score", { scores: { A: 6 } });
    bad("score", { scores: { A: -1 } });
    bad("points", { points: { A: 6, B: 6 } });
    bad("points", { points: { A: 1.5 } });
    bad("yesno", { yesno: { A: "maybe" } });
    bad("panel", { picks: ["A"] });
    bad("plurality", "A");
  });
  it("treats an empty choice as an abstention", () => expect(validateChoice("plurality", 1, {}, ["A"], { picks: [] })).toBeNull());
});
