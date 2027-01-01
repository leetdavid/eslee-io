# Deployment

On January 1, 2027 `even.eslee.io` still runs the old app from `leetdavid/even`, which signs people in with Clerk and stores its data on Neon. This page lists the steps that replace it with `apps/even`. Nothing below has been done yet. The new app starts with an empty database, because nothing in the old one has to be kept.

## What it will use

| Resource | Setting |
| --- | --- |
| PostgreSQL | A new Railway project `even`, Railway's SSL PostgreSQL 18 image, region Singapore |
| Vercel team and project | `eslee`, `even` (the existing project) |
| Vercel root directory | `apps/even`, Node.js 24 |
| Function region | `sin1`, close to the database (set in `vercel.json`) |
| GitHub source | `leetdavid/eslee-io`, production branch `main` |
| Domain | `even.eslee.io`, already attached to the Vercel project |

Even keeps its accounts and sessions in its own database, not in the shared one. Do not apply the root `.railway/` configuration to it.

## Settings

| Variable | Targets | Purpose |
| --- | --- | --- |
| `EVEN_DATABASE_URL` | production | Railway PostgreSQL through its public TCP proxy |
| `BETTER_AUTH_SECRET` | production | Signs sessions. A new random string of 32 characters or more, from `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | production | `https://even.eslee.io` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | production | Google sign-in. Without both, the Google button is hidden and email sign-in still works |

Previews get no database, so only the landing page works there. A build needs none of these variables. Never print the values or commit an env file.

## Switching over

1. Create the PostgreSQL service on Railway in Singapore, with a public TCP proxy and daily backups.
2. Create the tables from this repo. The migration runner takes an advisory lock and is safe to run again.

   ```sh
   EVEN_DATABASE_URL=<railway url> pnpm --filter @eslee/even db:migrate
   ```

3. In the Google Cloud console, create an OAuth client of the type "Web application", or use an existing one. Add the origin `https://even.eslee.io` and the redirect address `https://even.eslee.io/api/auth/callback/google`.
4. In the Vercel project `even`, add the variables above for production. Leave the old ones until step 7, because the old app needs them if it has to come back.
5. In the same project, disconnect `leetdavid/even` and connect `leetdavid/eslee-io`. Set the root directory to `apps/even`, allow files outside it, set Node.js 24, and clear any build or install command typed into the settings, because `vercel.json` has both.
6. Deploy `main` to production. On `https://even.eslee.io`:
   - create an account with an email and a password, and sign in with Google on another
   - make a group, open its invite link as the second account, add an expense and record a payment
   - sign out and check that the group's address leads to the sign-in page

   If something is wrong, use Instant Rollback in Vercel. The old deployment keeps its own variables and works until step 8. On the Hobby plan, which the team `eslee` has, the rollback only reaches the production deployment just before the current one. So finish these checks before anything else is pushed to `main`. After that, the way back is to connect `leetdavid/even` again and deploy it. After a rollback, Vercel does not move the domain to new deployments by itself: promote the next good one by hand.
7. Wait until the new app has been in use for some days, because the steps from here end the way back. Then remove the old variables from the Vercel project: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `DATABASE_URL`.
8. Delete Clerk's five DNS records for Even in Cloudflare. They are not in `infra/domain.tf`. The old app loads Clerk from `clerk.even.eslee.io`, so without them nobody can sign in to it.

   | Name | Target |
   | --- | --- |
   | `clerk.even` | `frontend-api.clerk.services` |
   | `accounts.even` | `accounts.clerk.services` |
   | `clkmail.even` | `mail.sr04uc98sm96.clerk.services` |
   | `clk._domainkey.even` | `dkim1.sr04uc98sm96.clerk.services` |
   | `clk2._domainkey.even` | `dkim2.sr04uc98sm96.clerk.services` |

   Keep `even` itself, a `CNAME` to `39df2e0cd4d4aca8.vercel-dns-017.com`. The records with the same names on `eslee.io` belong to another Clerk application, so leave them alone.
9. The owner deletes the old Neon database and Even's Clerk application. This cannot be undone. The old app only manages tables named `even_*`, so check first that nothing else lives in that database.

## Changing the tables

Tables are defined in `packages/db/src/schema/even.ts`, and the sign-in tables in `packages/db/src/schema/auth-schema.ts`. Generate and commit a migration, then apply it before deploying code that needs it:

```sh
pnpm --filter @eslee/even db:generate
EVEN_DATABASE_URL=<railway url> pnpm --filter @eslee/even db:migrate
```

Never push a schema. A change to `auth-schema.ts` for the shared database also needs a migration here.

## Running it locally

Copy `apps/even/.env.example` to `apps/even/.env.local` and set `BETTER_AUTH_SECRET`. `pnpm --filter @eslee/even dev` then starts on port 3013 with an embedded database in `.pglite`, so it needs neither Docker nor Railway.
