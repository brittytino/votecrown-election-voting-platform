# VoteCrown

An open-source, self-hosted election and voting platform for any group that has to choose: classes, colleges, clubs, housing societies, unions and companies. Ballots are secret, results are checkable, and it plays like a board game.

![Results night in VoteCrown](public/shots/results.webp)

## Run it

With Docker:

```bash
git clone https://github.com/brittytino/votecrown-election-voting-platform.git votecrown
cd votecrown
docker compose up -d
```

Or with Node 22 or newer (the SQLite driver compiles on install, so you also need Python 3 and a C++ compiler, such as `build-essential` on Debian and Ubuntu):

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. The first visitor creates the owner account, so do this before you share the address.

To look around with made-up data first, run `npm run seed` on an empty server (Docker: `docker compose exec votecrown node dist-server/cli.js seed-demo`). Sign in as `owner@demo.test` or `voter@demo.test` with the password `votecrown-demo`. Never load the demo on a server you'll use for real.

## What it does

**Choosing people**

- Eight methods: regular vote, approval, ranked choice (instant run-off, or STV for several seats), Borda, score, point budget, yes/no, and panel selection
- Eleven templates: representatives, boards, office bearers, works councils, awards, confidence votes and more
- Interview panels with your own scorecard, as advice, as a share of the result, or as the whole decision
- Rules for who can vote and stand, by department, year, shift or any column you import
- None of the above, quorum, tie settling with a recorded reason, and one-click run-offs

**Running an election**

- Six stages: draft, nominations, campaign, voting, counting, results. Voting can open and close on a schedule
- Self-nomination with officer approval, campaign pages, ballot symbols, photos, and questions to candidates
- Spreadsheet import, printable voting slips with QR codes, and a kiosk mode for shared devices
- A big-screen page for turnout and results night
- CSV results, anonymous ballot export for independent recounts, and backups

**Making it fun**

- 3D podiums, a ballot box called Tally, and a pawn for everyone to dress up
- XP, levels, hats, badges and a turnout league between departments. All of it can be turned off, and none of it depends on who someone votes for

## Roles

| Role | Can do |
| :--- | :--- |
| Owner | Everything, including backups and managing admins |
| Admin | People, settings and every election |
| Election officer | Create and run elections, approve candidates, declare results |
| Evaluator | Interview and score candidates |
| Observer | Read turnout, closed results and the audit log |
| Voter | Vote, stand, ask questions |

## Is it safe?

VoteCrown suits schools, clubs, societies and workplaces. **Don't use it for government elections.** [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md) explains what it protects against and what it can't.

## More

- [Hosting guide](docs/HOSTING.md): HTTPS, backups, updates, lost passwords
- [How votes are counted](docs/COUNTING.md)
- [Contributing](CONTRIBUTING.md)

## The landing page

The marketing page is a separate static build with no server behind it. `vercel.json` points Vercel at it, so importing this repository there deploys only that page. It fits the free plan: static files, no functions, no server.

The HTML is prerendered, and the 3D code loads after the text has painted (never for visitors who asked to save data). Links to GitHub and the site address come from Vercel's own variables; elsewhere, set `REPO_URL` and `SITE_URL`. To build it yourself, run `npm run build:landing` and serve `dist-landing`. To work on it, run `npm run dev:landing`.

## Licence

[MIT](LICENSE)
