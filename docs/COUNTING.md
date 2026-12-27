# How votes are counted

The engine is [`shared/tally.ts`](../shared/tally.ts), a pure function with tests in `tests/tally.test.ts`.

| Method | Each voter | Winner |
| :--- | :--- | :--- |
| Regular vote | Picks up to one per seat, or a limit you set | Most votes |
| Approval | Picks any number | Most approvals |
| Ranked choice | Ranks any number | See below |
| Borda | Ranks any number | Most points. With *n* candidates, first place earns *n* − 1 and last or unranked earns 0 |
| Score | Rates each from 0 to a maximum | Highest total. Unrated counts as 0 |
| Point budget | Splits a fixed number of points | Most points |
| Yes / No | Answers for each person | More yes than no, then the highest share of yes |
| Panel | No ballot | Highest panel average |

**Ranked choice** is the single transferable vote with a Droop quota, ⌊votes ÷ (seats + 1)⌋ + 1. Surplus votes move on at a reduced value (weighted inclusive Gregory). With one seat this is instant run-off voting. When two candidates tie for last, the one who was behind in the most recent earlier round goes out. If they were level throughout, candidate ID order decides, and the round table says so. If the tie would decide the last seat, it is reported as a tie instead.

**Mixing in a panel.** For every method except ranked choice, yes/no and panel, the final score is `vote share × (100 − weight)% + panel average × weight%`, both on a 0 to 100 scale. An unscored candidate gets 0 from the panel, so make sure everyone is scored.

**None of the above** wins a single seat, leaving it empty, only when it beats every candidate on votes.

**Ties** are never broken silently. An officer records a decision with a reason, or holds a run-off.
