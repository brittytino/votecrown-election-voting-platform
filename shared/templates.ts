import type { Method, OrgKind, PositionConfig, Rule } from "./types";

export interface TemplatePosition { title: string; seats?: number; method?: Method; config?: PositionConfig; candidate_rules?: Rule[]; description?: string }
export interface Template { id: string; name: string; blurb: string; for: OrgKind[]; positions: TemplatePosition[]; panel?: boolean; nomination?: "open" | "staff"; mascot: "cap" | "grad" | "hardhat" | "crown" | "party" | "tophat" | "headband" }

export const TEMPLATES: Template[] = [
  { id: "class-rep", name: "Class representative", blurb: "One rep and one deputy, regular vote.", for: ["class", "institution"], mascot: "cap", nomination: "open",
    positions: [{ title: "Class representative", config: { nota: true } }, { title: "Deputy representative", config: { nota: true } }] },
  { id: "house-captains", name: "Prefects and house captains", blurb: "Head prefect, sports captain and house captain by approval vote.", for: ["class"], mascot: "headband", nomination: "staff",
    positions: [{ title: "Head prefect", method: "approval" }, { title: "Sports captain", method: "approval" }, { title: "House captain", method: "approval" }] },
  { id: "office-bearers", name: "Office bearers", blurb: "Chair, vice chair and two secretaries, with an interview panel worth 40%.", for: ["institution", "organization"], mascot: "grad", panel: true, nomination: "open",
    positions: ["Chairperson", "Vice chairperson", "Secretary", "Joint secretary"].map((title) => ({ title, config: { panelWeight: 40 } })) },
  { id: "student-council", name: "Student council", blurb: "Ranked president plus a proportional five-seat council.", for: ["institution", "class"], mascot: "tophat", nomination: "open",
    positions: [{ title: "President", method: "ranked" }, { title: "Vice President", method: "ranked" }, { title: "Council members", method: "ranked", seats: 5 }] },
  { id: "committee", name: "Board or committee", blurb: "Chair, treasurer and three members at large.", for: ["organization"], mascot: "tophat", nomination: "open",
    positions: [{ title: "Chair", method: "ranked" }, { title: "Treasurer", config: { nota: true } }, { title: "Members at large", method: "approval", seats: 3 }] },
  { id: "team-lead", name: "Team lead selection", blurb: "Peers score candidates and a panel interviews them, split evenly.", for: ["industry"], mascot: "hardhat", panel: true, nomination: "staff",
    positions: [{ title: "Team lead", method: "score", config: { scoreMax: 5, panelWeight: 50 } }] },
  { id: "works-council", name: "Works council or safety reps", blurb: "Proportional seats filled by ranked ballots.", for: ["industry", "organization"], mascot: "hardhat", nomination: "open",
    positions: [{ title: "Works council", method: "ranked", seats: 5 }, { title: "Safety representative", config: { nota: true } }] },
  { id: "award", name: "Award or recognition", blurb: "Everyone gets 10 points to share out.", for: ["industry", "organization", "class", "institution"], mascot: "crown", nomination: "staff",
    positions: [{ title: "Person of the season", method: "points", config: { budget: 10 } }] },
  { id: "confidence", name: "Confidence vote", blurb: "Yes or no on each named person. Good for unopposed seats.", for: ["organization", "industry", "institution", "class"], mascot: "party", nomination: "staff",
    positions: [{ title: "Confirmation", method: "yesno", seats: 1 }] },
  { id: "appointment", name: "Panel appointment", blurb: "Interview scorecards only, no public ballot.", for: ["industry", "institution", "organization"], mascot: "grad", panel: true, nomination: "staff",
    positions: [{ title: "Appointed role", method: "panel" }] },
  { id: "blank", name: "Start from scratch", blurb: "One position, regular vote. Shape it your way.", for: ["class", "institution", "organization", "industry"], mascot: "party", nomination: "open",
    positions: [{ title: "New position" }] },
];
