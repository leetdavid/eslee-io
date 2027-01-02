# @eslee/auth

The sign-in of every app: people sign in at auth.eslee.io, and each app keeps its own people and sessions. [`apps/auth/docs/adr/0001`](../../apps/auth/docs/adr/0001-one-sign-in-for-all-apps.md) says why.

An app needs five things:

1. Its entry in `apps/auth/src/lib/apps.ts`.
2. The tables of `packages/db/src/schema/auth-schema.ts` in its database, and the variables `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET`.
3. `betterAuth({ ...authOptions(db), plugins: [esleeSignIn("<id>")], onAPIError: { errorURL: "<failed page>" } })`, served at `/api/auth/[...all]`.
4. A route that answers with `startSignIn(auth, { next, failed })`. Link to it with a plain `<a>`, because there is no page to load ahead.
5. `signOut("<id>")` from `@eslee/auth/client`.

`apps/yomi` is the smallest example. Locally, run `pnpm --filter @eslee/auth-server dev` next to the app.

Date a Globe takes only `authOptions`, and signs people in with GitHub itself.
