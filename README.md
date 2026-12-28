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
  Links in emails open the address the person was on, if it is a redirect URL.
  If it is not, they open the Site URL and do not work.
- Both email templates. A free project only accepts them once it sends email
  through its own SMTP server, set in the same place. Until then, add people by
  hand under Authentication, Users, already confirmed.
- A public Storage bucket called `brand` with `supabase/templates/email-mark.png`
  in it. The emails load their logo from there.

## Database

The tables live in `supabase/migrations`. To change them, add a new file; never
edit one that has already run. When a change reaches `main`, the "Database"
workflow applies it to the Supabase project in the repository secret
`SUPABASE_DB_URL`.

## Planning by voice

A person says what they want to do, in Bangla or English, and checks the plan
before it is added. The recording goes to the function in
`supabase/functions/plan-by-voice`, which asks Google Gemini what was said.
Hourfold keeps no recording and no text, only how often each person used it that
day: 20 times at most.

Until this is set up, nobody sees the microphone button. It needs:

1. A Gemini key from https://aistudio.google.com/apikey, in a Google project
   without billing, so that it can never cost anything.
2. That key as the function secret `GEMINI_API_KEY` in Supabase, under Edge
   Functions, Secrets.
3. A Supabase access token from https://supabase.com/dashboard/account/tokens, in
   the repository secret `SUPABASE_ACCESS_TOKEN`. With it, the "Functions"
   workflow puts the function online whenever it changes on `main`.

`GEMINI_MODEL` is an optional second function secret, for when Google retires
`gemini-3.5-flash-lite`.

Everyone with an account can use it, and all of them share the free limit of that
one Google project. When it is used up, voice says that it is busy.

On Gemini's free plan, Google may use recordings to improve its products and
people there may hear them. The app does not say so. Google's terms
(https://ai.google.dev/gemini-api/terms) also keep the free plan from users under
18, and from users in the European Economic Area, Switzerland and the United
Kingdom. Hourfold does not check either.

## Backups

The free Supabase plan makes no backups. Every Sunday the "Backup" workflow
copies all accounts and days, encrypts them, and keeps the file with its run for
90 days. It needs two repository secrets:

- `SUPABASE_DB_URL`, the same one as for the tables.
- `BACKUP_PASSPHRASE`, a long passphrase. Keep a copy outside GitHub, because
  GitHub never shows it again and no backup opens without it.

GitHub runs it on a schedule only from the default branch, and it refuses to run
while the repository is public. Run it once by hand after adding the secrets.

To put a backup back, connect a new Supabase project, run the "Database"
workflow to make its tables, then:

```sh
gpg --output backup.sql --decrypt hourfold-backup.sql.gpg
psql "<address of the new project>" --single-transaction \
  --set ON_ERROR_STOP=1 --file backup.sql
```

Delete `backup.sql` afterwards. It holds everyone's data in plain text.

## Before launch

1. Connect Supabase and enter the settings under Accounts.
2. Add both secrets, then run "Database" and "Backup" once by hand.
3. Put the site online with the two addresses in `.env.example`.
4. Send email through an SMTP server, then sign up with a new address and reset
   its password.
5. Try a whole day on a real phone and a PC, with the timer running on both.
6. Let search engines in: remove `robots` from `app/layout.tsx`, and its test.

## How it is built

- Next.js as a static export: no server, only the files in `out/`. A page about
  one item takes its id in the address, such as `/project?id=…`.
- Colours, type and spacing live in `app/tokens.css` and come from the Hourfold
  design guide.
- Fonts are Instrument Sans and IBM Plex Mono, both under the SIL Open Font
  License.
