# Hosting guide

VoteCrown is one Node process, one SQLite file and an `uploads` folder. It makes no outside network requests.

## Settings

| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port to listen on (with Docker, the port on the host) |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy |
| `DATA_DIR` | `./data` (`/data` in Docker) | Where the database and uploads live |
| `HOST` | `0.0.0.0` | Address to bind, without Docker |

## HTTPS

Use HTTPS for anything beyond a trusted local network. Without it, passwords and ballots cross the network in the clear. With [Caddy](https://caddyserver.com) this is the whole config:

```
vote.example.org {
    reverse_proxy localhost:3000
}
```

Then put `TRUST_PROXY=true` in `.env` and restart. That turns on secure cookies and lets sign-in limits see real addresses. Leave it off if there is no proxy, because visitors could then fake their address. Also stop the outside world reaching port 3000 directly, for example by changing the compose port to `127.0.0.1:3000:3000`.

Turn off the proxy's access log while voting is open. It pairs addresses with times.

## Backups

Owners can download the database under Settings. From the command line:

```bash
docker compose exec votecrown node dist-server/cli.js backup /data/backup.db
docker compose cp votecrown:/data/backup.db .
```

Copy `/data/uploads` too if you use photos. To restore, stop the server, put the file back as `votecrown.db`, delete any `votecrown.db-wal` and `votecrown.db-shm`, and start again.

Backups hold ballots and password hashes. Avoid taking several while voting is open: comparing two copies can show which ballot arrived between them.

## Updating

Back up first. The database upgrades itself on start.

```bash
git pull
docker compose up -d --build
```

## Lost password

Any admin can reset a password under People. If the only owner is locked out:

```bash
docker compose exec votecrown node dist-server/cli.js reset-password owner@example.org
```

## Check the audit log

```bash
docker compose exec votecrown node dist-server/cli.js verify-audit
```

Without Docker, replace `docker compose exec votecrown` with nothing and run the same `node dist-server/cli.js` commands from the project folder.
