# One sign-in for all apps

Date: 2 January 2027. Decided by David Lee.

## Context

Each app signed people in by itself, with its own Google client settings and its own password rules. Nobody checked the address behind a password, so a person could take somebody else's address first. Every new app had to solve this again.

## Decision

`auth.eslee.io` is the only place where people sign in. It is an OpenID Connect provider, built with Better Auth and its OAuth provider plugin. An app sends people there and gets them back with a code, which its server exchanges for the person's address and name.

- **Two ways in: Google, and a code by email.** Both prove the address. For an address that is not at Gmail or Google Workspace, Google says that somebody proved it once, maybe not its owner of today. There are no passwords.
- **Each app keeps its own people, sessions and data** in its own database. It finds a person by their verified address the first time, and by their account after that.
- **The apps have no secret.** PKCE ties each code to the browser that asked for it, and a code only goes to an address in `src/lib/apps.ts`. A secret would add a value to keep in two places for every app, and would not stop any attack that these two leave open.
- **Nobody is asked for consent,** because every app is ours.
- **Date a Globe keeps its own GitHub sign-in for now.** It uses the person's GitHub access to check what they may change in the repository, and that is not something this server gives out.

## Alternatives

**One cookie for all of `.eslee.io`.** Simpler, but each app's server would then receive a session that opens every other app. It also cannot work on another domain.

**Each app with its own Google and email sign-in from a shared package.** This is what existed. Each app needs its own redirect address at Google, its own limits on codes and its own pages.

## Consequences

- When `auth.eslee.io` is down, nobody can sign in to any app. People who are signed in stay signed in.
- An app has to end the session at `auth.eslee.io` too when somebody signs out. Otherwise the next person at that computer gets in without being asked. `/sign-out?app=<id>` does this.
- Somebody who knows an address can be a nuisance to its owner: three wrong tries end a code, whoever makes them, and up to 40 emails a day go to one address. `src/server/code-limits.ts` keeps one visitor from blocking an address. Three visitors together can still use up the 90 emails that everybody shares in a day. Sign-in with Google is not affected by any of this.
- An app finds a person again by their address when their account was deleted and made again. Everything that signs people in here has to prove the address.
