import "server-only";

import { isLocal } from "@/lib/apps";

const MINUTES = 10;

/** How long a code works, in seconds. */
export const CODE_LIFETIME = MINUTES * 60;

export const canSendCodes = () => Boolean(process.env.RESEND_API_KEY) || isLocal();

/** Sends the code for a sign-in. `app` is the name of the app the person came from. */
export async function sendCode(to: string, code: string, app = "eslee.io") {
  if (!process.env.RESEND_API_KEY) {
    if (!isLocal()) throw new Error("RESEND_API_KEY is not set");
    console.info(`The code for ${to} is ${code}`);
    return;
  }
  const answer = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "eslee.io <sign-in@auth.eslee.io>",
      to: [to],
      subject: `${code} is your eslee.io code`,
      text: textOf(code, app),
      html: htmlOf(code, app),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(`Resend answered ${answer.status}: ${await answer.text()}`);
}

const HOW = `It works for ${MINUTES} minutes. Enter it only on auth.eslee.io, and do not send it to anyone.`;
const NOT_YOU =
  "If you did not ask for this code, you can ignore this email. Nobody can sign in without the code.";

const textOf = (code: string, app: string) =>
  `Your code to sign in to ${app}:\n\n${code}\n\n${HOW}\n\n${NOT_YOU}\n`;

const htmlOf = (code: string, app: string) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="color-scheme" content="light dark"></head>
<body style="margin:0;padding:40px 24px;font:16px/1.5 Inter,system-ui,sans-serif">
<p style="margin:0;font-weight:700;letter-spacing:-0.03em">eslee.io</p>
<p style="margin:28px 0 0">Your code to sign in to ${app}:</p>
<p style="margin:12px 0 20px;font-size:40px;font-weight:700;letter-spacing:0.16em;line-height:1.2">${code}</p>
<p style="margin:0">${HOW}</p>
<p style="margin:20px 0 0;font-size:14px;opacity:0.7">${NOT_YOU}</p>
</body>
</html>`;
