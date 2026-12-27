# Contributing

```bash
npm install
npm run seed   # optional demo data, on an empty database
npm run dev    # app on http://localhost:8080, API on 3000
```

| Folder | Holds |
| :--- | :--- |
| `shared/` | Types, permissions, templates, XP and the counting engine. Used by both sides |
| `server/` | Fastify API and SQLite. `db.ts` has the schema, `elections.ts` the rules |
| `src/` | React app. `three/` has the 3D scenes, `art/` the SVG characters, `ui/` the shared parts |
| `src/landing/` | The marketing page, built with `npm run build:landing` |

Before you open a pull request, run `npm run typecheck && npm run lint && npm test`.

House rules:

- Never store, log or return anything that links a voter to a ballot.
- Check permissions on the server. Hiding a button isn't enough.
- Add schema changes as a new entry at the end of `MIGRATIONS` in `server/db.ts`. Don't edit old ones.
- Any change to counting needs a test with a result worked out by hand.
- In the interface, things you can press have depth and everything else is flat.
