export const PRODUCT = "VoteCrown";

export const ROLES = ["owner", "admin", "officer", "evaluator", "observer", "voter"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; blurb: string }> = {
  owner: { label: "Owner", blurb: "Full control, including backups and other admins." },
  admin: { label: "Admin", blurb: "Manages people, settings and every election." },
  officer: { label: "Election officer", blurb: "Creates and runs elections, approves candidates, declares results." },
  evaluator: { label: "Evaluator", blurb: "Interviews candidates and scores them on the panel scorecard." },
  observer: { label: "Observer", blurb: "Read-only view of turnout, closed results and the audit log." },
  voter: { label: "Voter", blurb: "Votes, stands for positions and asks candidates questions." },
};

export type Perm = "elections" | "people" | "peopleView" | "settings" | "backup" | "audit" | "monitor" | "evaluate";
const GRANTS: Record<Perm, Role[]> = {
  elections: ["owner", "admin", "officer"],
  people: ["owner", "admin"],
  peopleView: ["owner", "admin", "officer"],
  settings: ["owner", "admin"],
  backup: ["owner"],
  audit: ["owner", "admin", "observer"],
  monitor: ["owner", "admin", "officer", "observer"],
  evaluate: ["owner", "admin", "evaluator"],
};
export const can = (role: Role | undefined | null, perm: Perm) => !!role && GRANTS[perm].includes(role);

export const METHODS = ["plurality", "approval", "ranked", "borda", "score", "points", "yesno", "panel"] as const;
export type Method = (typeof METHODS)[number];

export const METHOD_INFO: Record<Method, { label: string; short: string; blurb: string; best: string }> = {
  plurality: { label: "Regular vote", short: "Pick your choice", blurb: "One pick per seat. Most votes wins.", best: "Simple contests with a few candidates" },
  approval: { label: "Approval", short: "Pick everyone you support", blurb: "Tick as many candidates as you like. The most approved wins.", best: "Crowded fields and committees" },
  ranked: { label: "Ranked choice", short: "Rank in order", blurb: "Rank candidates. The last placed drops out and their votes transfer (STV when there are several seats).", best: "Majority support and proportional committees" },
  borda: { label: "Borda count", short: "Rank in order", blurb: "Each rank earns points, so broad second-choice support counts.", best: "Consensus picks in small groups" },
  score: { label: "Score", short: "Rate each candidate", blurb: "Rate every candidate. The highest average wins.", best: "Awards and shortlists" },
  points: { label: "Point budget", short: "Spend your points", blurb: "Split a fixed number of points between candidates.", best: "Showing how strongly people feel" },
  yesno: { label: "Yes / No", short: "Confirm or reject", blurb: "Vote yes or no on each candidate. More yes than no is elected.", best: "Unopposed seats and confidence votes" },
  panel: { label: "Panel selection", short: "Decided by interview", blurb: "Evaluators interview and score candidates. There is no public ballot.", best: "Appointed roles and interviews" },
};

export const PHASES = ["draft", "nominations", "campaign", "voting", "closed", "published", "cancelled"] as const;
export type Phase = (typeof PHASES)[number];
export const PHASE_INFO: Record<Phase, { label: string; blurb: string }> = {
  draft: { label: "Draft", blurb: "Only election staff can see it." },
  nominations: { label: "Nominations", blurb: "Eligible people can put themselves forward." },
  campaign: { label: "Campaign", blurb: "Candidates are final. Voters read up and ask questions." },
  voting: { label: "Voting open", blurb: "The ballot box is open." },
  closed: { label: "Counting", blurb: "The box is sealed. Staff can review the count." },
  published: { label: "Results out", blurb: "Everyone can see the results." },
  cancelled: { label: "Cancelled", blurb: "This election was called off." },
};
export const NEXT_PHASES: Record<Phase, Phase[]> = {
  draft: ["nominations", "campaign", "voting", "cancelled"],
  nominations: ["draft", "campaign", "voting", "cancelled"],
  campaign: ["nominations", "voting", "cancelled"],
  voting: ["closed", "cancelled"],
  closed: ["published"],
  published: [],
  cancelled: [],
};

export interface Rule { field: string; values: string[] }
export interface PositionConfig {
  maxChoices?: number; // plurality
  scoreMax?: number; // score
  budget?: number; // points
  nota?: boolean; // plurality and approval
  panelWeight?: number; // 0-100, share of the final score decided by the panel
}
export const NOTA = "NOTA";

export type Choice =
  | { picks: string[] }
  | { ranking: string[] }
  | { scores: Record<string, number> }
  | { points: Record<string, number> }
  | { yesno: Record<string, "yes" | "no"> };

export interface Criterion { id: string; label: string }
export const DEFAULT_CRITERIA: Criterion[] = [
  { id: "presentation", label: "Presentation skills" },
  { id: "communication", label: "Communication skills" },
  { id: "visionAndMission", label: "Vision and mission" },
  { id: "achievements", label: "Achievements" },
  { id: "leadership", label: "Leadership" },
  { id: "problemSolving", label: "Problem solving" },
  { id: "teamwork", label: "Teamwork" },
  { id: "creativityAndInnovation", label: "Creativity and innovation" },
  { id: "motivationAndPassion", label: "Motivation and passion" },
  { id: "professionalism", label: "Professionalism" },
];

export const PAWN_COLORS = ["marigold", "tomato", "leaf", "sky", "ink", "rose", "teal", "sand"] as const;
export const PAWN_FACES = ["smile", "grin", "wink", "calm", "wow"] as const;
/** Hats unlock as people level up. The number is the level needed. */
export const PAWN_HATS = { none: 1, cap: 1, party: 2, beanie: 2, grad: 3, headband: 3, hardhat: 4, tophat: 5, crown: 7 } as const;
export type PawnHat = keyof typeof PAWN_HATS;
export interface Pawn { color: (typeof PAWN_COLORS)[number]; face: (typeof PAWN_FACES)[number]; hat: PawnHat }
export const defaultPawn = (seed: string): Pawn => {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { color: PAWN_COLORS[h % PAWN_COLORS.length], face: PAWN_FACES[(h >> 4) % PAWN_FACES.length], hat: "none" };
};

export const SYMBOLS = ["kite", "umbrella", "bike", "lamp", "tree", "rocket", "key", "anchor", "bell", "feather", "sailboat", "mountain", "sprout", "guitar", "compass", "drum", "clock", "glasses", "pencil", "plane"] as const;

export type OrgKind = "class" | "institution" | "organization" | "industry";
export const ORG_KINDS: Record<OrgKind, { label: string; member: string; members: string; group: string; idLabel: string; fields: string[]; blurb: string }> = {
  class: { label: "Class or school", member: "student", members: "students", group: "House or section", idLabel: "Roll number", fields: ["section", "grade"], blurb: "Class reps, prefects, house captains" },
  institution: { label: "College or institution", member: "student", members: "students", group: "Department", idLabel: "Register number", fields: ["year", "shift"], blurb: "Student councils, clubs, faculty senates" },
  organization: { label: "Club, society or NGO", member: "member", members: "members", group: "Chapter", idLabel: "Member ID", fields: ["membership"], blurb: "Boards, committees, housing societies, unions" },
  industry: { label: "Company or workplace", member: "employee", members: "employees", group: "Department", idLabel: "Employee ID", fields: ["site", "grade"], blurb: "Team leads, safety reps, works councils, awards" },
};

export interface OrgSettings {
  name: string; kind: OrgKind; motto: string; logo: string | null;
  registration: "off" | "approval"; gamification: boolean; publicPortal: boolean;
}

export interface TallyRow { id: string; votes: number; share: number; panel: number | null; score: number; no?: number }
export interface TallyRound { counts: Record<string, number>; elected: string[]; eliminated: string[]; exhausted: number; note?: string }
export interface TallyResult {
  method: Method; ballots: number; valid: number; abstained: number; rows: TallyRow[]; winners: string[];
  tie: { ids: string[]; seats: number } | null; notaVotes: number | null; notaWon: boolean; quota?: number; rounds?: TallyRound[];
}
