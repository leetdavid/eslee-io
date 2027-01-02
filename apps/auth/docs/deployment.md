# Deployment

`auth.eslee.io` runs `apps/auth`. [ADR 0001](./adr/0001-one-sign-in-for-all-apps.md) says why it exists.

## Owned resources

| Resource | Identity |
| --- | --- |
| Railway workspace | David Lee, `a4ce1948-c1ed-4fe6-a376-f3c8a693d164` |
| Railway project | auth, `35937dc6-bde6-4a29-8e37-e52a4e6656a4` |
| Railway environment | production, `656f0578-176a-4631-a879-d42dca71cd7f` |
| PostgreSQL service | Postgres, `3583a970-843c-4a0f-b454-622638acf900`, Railway's SSL PostgreSQL 18 image |
| Persistent volume | instance `18554c27-7b6d-4403-b12e-9c84d220c4f8` |
| Database region | Singapore (`asia-southeast1-eqsg3a`) |
| Vercel team and project | eslee, auth-eslee-io, `prj_YH85g9C1w6I7xh60TBvkXqg1TwmQ` |
| Vercel root directory | `apps/auth`, Node.js 24 |
| Function region | `sin1`, close to the database (set in `vercel.json`) |
| GitHub source | `leetdavid/eslee-io`, production branch `main` |
| DNS | the `auth` record in `infra/domain.tf` |

Do not apply the root `.railway/` configuration to this database. The service variable `DATABASE_PUBLIC_URL` holds the address that Vercel and migrations use, through a public TCP proxy to port 5432. The database has daily backups kept for 6 days, weekly ones for 27 days and monthly ones for 89 days, read back after configuration.

## Settings

| Variable | Targets | Purpose |
| --- | --- | --- |
| `AUTH_DATABASE_URL` | production | Railway PostgreSQL through its public TCP proxy |
| `BETTER_AUTH_SECRET` | production | Signs sessions and the apps' requests, and encrypts the signing key of the tokens. It belongs to this project only, and is not the shared one of the team |
| `BETTER_AUTH_URL` | production | `https://auth.eslee.io` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | production and preview | Google sign-in, shared by the team. Without both, the Google button is hidden |
| `RESEND_API_KEY` | production | Sends the email with the code. Without it, sign-in by email is hidden |

Previews get no database, so nobody can sign in there. A build needs none of these variables. Never print the values or commit an env file.

Google sign-in needs the redirect address `https://auth.eslee.io/api/auth/callback/google` on the Google OAuth client. The email comes from `sign-in@auth.eslee.io`, so `auth.eslee.io` has to be a verified domain at Resend.

## Adding an app

1. Add it to the list in `src/lib/apps.ts`. Each server writes the list to the database when it starts, and no address outside the list gets anybody back.
2. Give the app the sign-in of `@eslee/auth`, with the same id.

To remove an app, take it out of the list. Its row in `oauth_client` can stay: without the list it opens nothing.

## Changing the tables

Better Auth defines the tables, in `packages/db/src/schema/auth-server.ts`. Generate and commit a migration, then apply it before deploying code that needs it:

```sh
pnpm --filter @eslee/auth-server db:generate
AUTH_DATABASE_URL=<railway url> pnpm --filter @eslee/auth-server db:migrate
```

Never push a schema.

## Running it locally

Copy `apps/auth/.env.example` to `apps/auth/.env.local` and set `BETTER_AUTH_SECRET`. `pnpm --filter @eslee/auth-server dev` then starts on port 3014 with an embedded database in `.pglite`, and prints each code in the terminal instead of sending it. An app that runs on localhost signs people in there.
