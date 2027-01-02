# Auth

This context describes the one place where people sign in to the apps on eslee.io.

**Account**:
One person's email address and name at auth.eslee.io. The same account works in every app.
_Avoid_: user, profile

**App**:
A site on eslee.io that sends people here to sign in, such as Even. The list in `src/lib/apps.ts` says which ones there are. OAuth calls an app a client.
_Avoid_: client, service

**Person in an app**:
What an app keeps about somebody: its own row, with its own sessions and data. The app finds it by the account, and makes it at the first sign-in. Deleting the account does not delete it.
_Avoid_: account

**Code**:
The six digits that somebody gets by email to sign in. It works for 10 minutes and for three wrong tries.
_Avoid_: password, OTP, token

**Request**:
What an app sends along with somebody who has to sign in: who the app is, where to go back to, and a signature that nobody can change. It works for 10 minutes.
_Avoid_: session
