# Hourfold

A day planner that shows what you planned next to what really happened, on
phone and PC.

## Run it

Needs Node.js 22 or newer, and Docker for the local copy of Supabase.

```sh
npm install
npm run supabase      # start a local Supabase, with the tables in it
npm run dev           # work on it at http://localhost:3000
```

Emails that Hourfold sends on your computer never leave it. Read them at
http://127.0.0.1:54324. `npx supabase stop --no-backup` stops Supabase and
clears its data.

`npm run build` makes the files that go online, in `out/`. The two addresses in
`.env.example` tell it which Supabase project to use. Without them it still
builds, and says that accounts are not open yet.

## Checks

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:db                         # who can reach which rows
npm run build:local && npm run test:e2e # every screen, at phone and PC sizes
```

The browser tests need the local Supabase running. `test:db` makes a new empty
database each time, on the Postgres server in `TEST_DATABASE_URL` or otherwise
on `localhost:5432`. The local Supabase works too:
`TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres`.

GitHub runs all of these on every pull request.

## Accounts

Supabase handles passwords and emails. `supabase/config.jsonc` and the emails in
`supabase/templates` set up the local copy. A Supabase project online needs the
same settings, entered by hand:

- "Confirm email" and "Confirm phone" both on. With only one of them, Supabase
  tells strangers whether an email address has an account.
- Passwords of at least 8 characters.
- The site's address as the Site URL, and `<address>/**` as a redirect URL.
- Both email templates. A free project only accepts them once it sends email
  through its own SMTP server, set in the same place. Until then, add people by
  hand under Authentication, Users, already confirmed.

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
