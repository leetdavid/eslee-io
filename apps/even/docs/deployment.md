# Deployment

`even.eslee.io` has run `apps/even` since January 2, 2027. Before that it ran `leetdavid/even`, which signed people in with Clerk and kept its data on Neon. The new app started with an empty database, because nothing in the old one had to be kept. [What is left of the old app](#what-is-left-of-the-old-app) lists the parts still to remove.

## Owned resources

| Resource | Identity |
| --- | --- |
| Railway workspace | David Lee, `a4ce1948-c1ed-4fe6-a376-f3c8a693d164` |
| Railway project | even, `eb1e418c-8a0d-4b3d-9086-fd95af15a62d` |
| Railway environment | production, `45b20144-54dc-48bb-93b7-ad5b34a38c0d` |
| PostgreSQL service | Postgres, `15767260-5ec4-4edc-b735-dcd109479eed`, Railway's SSL PostgreSQL 18 image |
| Persistent volume | instance `ad801a07-c4cb-4d31-969e-eecdef203507` |
| Public TCP proxy | `384ca6f6-3b7e-4d69-ac8f-599df26ad314`, port 5432, so Vercel can reach the database |
| Database region | Singapore (`asia-southeast1-eqsg3a`) |
| Photo bucket | even-photos, `7c997cc7-a2f6-4c73-8ade-a92624c0eaba`, private, region `sin`, in the same Railway project and environment |
| Vercel team and project | eslee, even, `prj_peJ1ZdrgiRiYNAcWK4MVkq1MZYDI` |
| Vercel root directory | `apps/even`, Node.js 24 |
| Function region | `sin1`, close to the database (set in `vercel.json`) |
| GitHub source | `leetdavid/eslee-io`, production branch `main` |

Even keeps its accounts and sessions in its own database, not in the shared one. Do not apply the root `.railway/` configuration to it. The service variable `DATABASE_PUBLIC_URL` holds the address that Vercel and migrations use. The database has daily backups kept for 6 days, weekly ones for 27 days and monthly ones for 89 days, read back after configuration.

## Settings

| Variable | Targets | Purpose |
| --- | --- | --- |
| `EVEN_DATABASE_URL` | production | Railway PostgreSQL through its public TCP proxy |
| `BETTER_AUTH_SECRET` | production | Signs sessions. A new random string of 32 characters or more, from `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | production | `https://even.eslee.io` |
| `EVEN_BUCKET_ENDPOINT`, `EVEN_BUCKET_NAME`, `EVEN_BUCKET_ACCESS_KEY_ID`, `EVEN_BUCKET_SECRET_ACCESS_KEY` | production | The bucket that keeps [photos](#photos). Without all four, no screen mentions photos and everything else works |
| `EVEN_BUCKET_REGION` | none | Only if the bucket's region is not `auto` |

Previews get no database, so only the landing page works there. A build needs none of these variables. Never print the values or commit an env file.

People sign in at `auth.eslee.io`, and Even keeps its own people and sessions. [`packages/auth`](../../../packages/auth/README.md) is what the two agree on.

## What is left of the old app

Wait until the new app has been in use for some days, because these steps end the way back. Until then, the way back is to connect `leetdavid/even` again with an empty root directory and Node.js 22, and deploy it.

1. Remove the old variables from the Vercel project: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `DATABASE_URL`, and the others that came with the Neon connection (`DATABASE_URL_UNPOOLED`, `PG*`, `POSTGRES_*`, `NEON_PROJECT_ID`, `*STACK*`).
2. Delete Clerk's five DNS records for Even in Cloudflare. They are not in `infra/domain.tf`. The old app loads Clerk from `clerk.even.eslee.io`, so without them nobody can sign in to it.

   | Name | Target |
   | --- | --- |
   | `clerk.even` | `frontend-api.clerk.services` |
   | `accounts.even` | `accounts.clerk.services` |
   | `clkmail.even` | `mail.sr04uc98sm96.clerk.services` |
   | `clk._domainkey.even` | `dkim1.sr04uc98sm96.clerk.services` |
   | `clk2._domainkey.even` | `dkim2.sr04uc98sm96.clerk.services` |

   Keep `even` itself, a `CNAME` to `39df2e0cd4d4aca8.vercel-dns-017.com`. The records with the same names on `eslee.io` belong to another Clerk application, so leave them alone.
3. The owner deletes the old Neon database and Even's Clerk application. This cannot be undone. The old app only manages tables named `even_*`, so check first that nothing else lives in that database.

## Photos

A photo is a row in `even_photo` and two JPEG files in the bucket, named after the row's id: `<id>` and `<id>-tile`, the small copy that lists show. The browser makes both files before it sends them, so a photo from Even's own form is no longer than 2000 pixels and carries nothing that a phone writes into a photo. Even checks the size and the kind of a file, and does not draw it again: somebody in the group who sends a request by hand can store a JPEG as it is. The bucket is private. Even reads and writes it for people, through `/api/photos`, and checks on every request that the person is in the photo's group.

`railway bucket -b even-photos -e production credentials --json` shows the bucket's endpoint, name and two keys. Send each value straight into `vercel env add`, so none is printed. Even puts the bucket's name in front of the endpoint's host, which is Railway's URL style for buckets made since that became its default; the `urlStyle` in that output has to be `virtual`.

A photo that somebody picked waits for its expense with no entry in its row. When anybody adds the next photo, Even deletes the waiting photos that are older than a day, whoever picked them and at most 50 at a time, and all but the newest 20 of the person who adds. So the waiting photos of somebody who has left go too. No job does this on a timer: with nobody adding photos, old waiting photos stay.

Even deletes the files of a photo when the photo is taken off an expense, and when its group is deleted. If the bucket fails then, the rows are already gone, and the log has `Even could not delete these files of photos` with the names of the files.

A browser keeps its copy of a photo, but asks Even each time whether it may still show it (`Cache-Control: private, no-cache` with an `ETag`). Somebody who has signed out or left the group gets a 404, so a kept copy is no use to them.

Locally, without the four variables, the files go to `apps/even/.photos`.

Why the files are in a bucket, and why people read them through Even: [ADR 0001](adr/0001-photos-in-a-private-bucket-read-through-even.md).

## Changing the tables

Tables are defined in `packages/db/src/schema/even.ts`, and the sign-in tables in `packages/db/src/schema/auth-schema.ts`. Generate and commit a migration, then apply it before deploying code that needs it. One that drops something goes after the deployment:

```sh
pnpm --filter @eslee/even db:generate
EVEN_DATABASE_URL=<railway url> pnpm --filter @eslee/even db:migrate
```

Never push a schema. A change to `auth-schema.ts` for the shared database also needs a migration here.

## Running it locally

Copy `apps/even/.env.example` to `apps/even/.env.local` and set `BETTER_AUTH_SECRET`. `pnpm --filter @eslee/even dev` then starts on port 3013 with an embedded database in `.pglite`, so it needs neither Docker nor Railway. To sign in, also start `pnpm --filter @eslee/auth-server dev`, which prints the code for any address you enter.
