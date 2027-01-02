# Photos in a private bucket, read through Even

Date: 2 January 2027. David Lee decided where the files are and who may see them. How Even serves them follows from that.

## Context

An expense takes up to five photos, mostly of receipts. A receipt shows what somebody paid, where, and sometimes with which card. Only the people in the expense's group may see it. Even runs as functions on Vercel, which keep no files.

## Decision

The files are in `even-photos`, a private Railway bucket in Even's own Railway project, next to its database. A photo is a row in the database and two JPEG files in the bucket.

- **Nobody gets an address of the bucket.** The browser sends a photo to `/api/photos` and reads it from there. On every request Even checks that the person is in the photo's group. Somebody who is not gets the same answer as for no photo.
- **The browser shrinks a photo before it sends it.** So a photo fits in one request to a Vercel function, and a photo from Even's own form carries nothing that a phone writes into it, such as the place it was taken. Even does not draw a photo again on the server. Somebody in the group who sends a request by hand can store a JPEG as it is.
- **Without the bucket's four variables Even has no photos,** and everything else works.

## Alternatives

**Signed addresses of the bucket.** The browser would send and read the files with no function of Even's between them, which is faster and costs no function time. But a signed address opens the photo for anybody who has it until it runs out, and that includes somebody who has left the group since. Even also could not check what a browser puts in the bucket.

**A Cloudflare R2 bucket.** Free up to 10 GB. Each change to it needs a Terraform Cloud run, and Even would need a new API token. The Railway bucket costs $0.015 for each GB a month with no charge for downloads, and Even's database and files are then in one project.

## Consequences

- Every photo that somebody looks at runs a function and passes through it. A browser keeps its copy, so this is once for each browser and a short question after that.
- No photo can be larger than a request to a Vercel function, 4.5 MB. Even takes 4 MB at most, and a photo of 2000 pixels is well under that.
- The row of a photo and its files are in two places, with no transaction over both. Even deletes the row first. When the bucket fails then, files stay that nobody can reach, and the log names them.
- Even talks to the bucket as to any S3 store (`src/server/photo-store.ts`). To move to another one, copy the files and change the four variables.
