export const XP: Record<string, { xp: number; label: string }> = {
  profile: { xp: 20, label: "Styled your pawn" },
  meet: { xp: 10, label: "Read a candidate's pitch" },
  question: { xp: 15, label: "Asked a question" },
  vote: { xp: 50, label: "Cast a ballot" },
  verify: { xp: 20, label: "Checked your receipt" },
  nominate: { xp: 40, label: "Stood for a position" },
  evaluate: { xp: 25, label: "Scored a candidate" },
};
/** Level n starts at 40 * n * (n - 1) XP: 0, 80, 240, 480, 800, 1200... */
export const levelFor = (xp: number) => {
  let level = 1;
  while (40 * (level + 1) * level <= xp) level++;
  const from = 40 * level * (level - 1);
  const to = 40 * (level + 1) * level;
  return { level, from, to, progress: (xp - from) / (to - from) };
};
export const BADGES: { id: string; name: string; how: string; kind: string; count: number }[] = [
  { id: "first-vote", name: "Inked", how: "Cast your first ballot", kind: "vote", count: 1 },
  { id: "regular", name: "Regular", how: "Vote in three elections", kind: "vote", count: 3 },
  { id: "homework", name: "Did the homework", how: "Read five candidate pitches", kind: "meet", count: 5 },
  { id: "curious", name: "Hand up", how: "Ask a candidate a question", kind: "question", count: 1 },
  { id: "auditor", name: "Trust, but verify", how: "Check a ballot receipt", kind: "verify", count: 1 },
  { id: "brave", name: "Hat in the ring", how: "Stand for a position", kind: "nominate", count: 1 },
  { id: "panelist", name: "Sharp eye", how: "Score five candidates", kind: "evaluate", count: 5 },
  { id: "dressed", name: "Dressed up", how: "Style your pawn", kind: "profile", count: 1 },
];
