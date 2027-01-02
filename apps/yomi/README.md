<p align="center">
  <img src="https://raw.githubusercontent.com/leetdavid/eslee-io/main/apps/yomi/public/yomi-logo.svg" alt="Yomi logo" height="52" />
</p>

# Yomi

Yomi is an AI-powered Japanese language learning tool. Paste or type Japanese text and get instant translations (Japanese ↔ English or Japanese ↔ Korean), automatic furigana (kanji reading annotations), and vocabulary extraction. Save your translations as **clips** — bilingual study cards you can revisit, edit, and build a vocabulary list from.

🔗 [yomi.eslee.io](https://yomi.eslee.io)

Use Yomi to save clips of Japanese text and automatically add furigana and translations. Great for learners who want to study real-world Japanese content — song lyrics, articles, or conversations — with reading aids and bilingual context in one place.

## How it works

1. **Translate** — Paste Japanese text into the editor and get an AI translation instantly
2. **Add furigana** — Annotate kanji with their hiragana readings in one click
3. **Save as a clip** — Store the bilingual content as a reusable study card with JLPT level and tags
4. **Build vocabulary** — Highlighted words are automatically extracted into your personal vocabulary list

![The clip editor showing Japanese text with furigana and an English translation below](https://raw.githubusercontent.com/leetdavid/eslee-io/main/apps/yomi/public/yomi-tutorial.png)

## Sign-in

Email and password always work. Google and GitHub each need a client ID and secret in the Vercel project `yomi-eslee-io`. Without them that button is hidden. A new value takes effect at the next deployment.

| Provider | Variables | Redirect address |
| --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `https://yomi.eslee.io/api/auth/callback/google` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `https://yomi.eslee.io/api/auth/callback/github` |

Yomi sends no email to check an address. So when somebody first signs in with Google or GitHub, a password that was set for the same address before stops working.
