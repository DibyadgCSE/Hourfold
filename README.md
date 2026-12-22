# Hourfold

A day planner that shows what you planned next to what really happened, on
phone and PC.

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev        # work on it at http://localhost:3000
npm run build      # build the files that go online, into out/
npm start          # serve out/ at http://localhost:3000
```

## Checks

```sh
npm run lint
npm run typecheck
npm run test:db    # who can reach which rows, needs Postgres 15 or newer
npm run test:e2e   # phone and PC sizes, needs a build first
```

`test:db` connects to `postgres://postgres:postgres@localhost:5432/postgres`
unless `TEST_DATABASE_URL` says otherwise. It makes a new empty database each
time and removes it afterwards.

GitHub runs all of these on every pull request.

## Database

The tables live in `supabase/migrations`. To change them, add a new file; never
edit one that has already run. When a change reaches `main`, the "Database"
workflow applies it to the Supabase project in the repository secret
`SUPABASE_DB_URL`.

## How it is built

- Next.js as a static export: no server, only the files in `out/`. A page about
  one item takes its id in the address, such as `/project?id=…`.
- Colours, type and spacing live in `app/tokens.css` and come from the Hourfold
  design guide.
- Fonts are Instrument Sans and IBM Plex Mono, both under the SIL Open Font
  License.
