# Security model

## What VoteCrown protects

**Who voted for whom.** Casting a ballot writes two unrelated records in one transaction. `participation` holds the voter and the time. `ballots` holds the choices under a random receipt, with no voter, no time and no insertion order. The receipt is shown to the voter once and never logged.

**One person, one ballot.** The participation record has a unique key per voter and election, checked in the same transaction.

**Early totals.** The server refuses to show results to anyone, owners included, until voting closes. An officer can turn on live results before voting opens. The app warns against it.

**Changed ballots.** Each ballot has a SHA-256 fingerprint. When voting closes, all fingerprints are combined into a Merkle root, the seal, which goes in the audit log. Results pages recompute it every time and show an alarm if it differs. Voters can check their own receipt at `/verify`.

**Vote selling.** The receipt page confirms that a ballot is stored and intact. It never shows the choices.

**A rewritten history.** Audit entries form a hash chain. Note the latest hash somewhere else, and any later rewrite can be detected.

**Accounts.** Passwords use scrypt. Session tokens and voting codes are stored as SHA-256 hashes. Repeated wrong guesses are blocked. Voting codes can't open staff tools or change passwords.

## What it can't protect against

- **A dishonest server operator.** Anyone who controls the machine can change the code, watch memory, or compare database copies between votes to link a person to a ballot. The operator can also rewrite the ballots, the seal and the log together, unless someone kept the old seal or hash.
- **Admins who act as voters.** An admin can reset a voter's password or reissue their code, then vote as them. Both actions are in the audit log. Have an observer review it.
- **Very small groups.** If everyone in a group votes the same way, the result shows it. Rules that give a few people a different set of positions make their ballots easier to recognise.
- **Someone looking over a shoulder**, or malware on a voter's device.

For anything contested, name an observer who is independent of the server operator. Have them write down the seal when voting closes.

## Reporting a problem

See [SECURITY.md](../SECURITY.md).
