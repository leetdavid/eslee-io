import type { ReactNode } from "react";
import { Balances } from "@/components/balance";
import { Level } from "@/components/level";
import { Wordmark } from "@/components/mark";
import { SplitDemo } from "@/components/split-demo";
import { ButtonLink } from "@/components/ui";
import { formatMoney } from "@/lib/money";

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Even",
  url: "https://even.eslee.io",
};

const PAYMENTS = [
  ["You pay Mina", 130500],
  ["Priya pays Theo", 160500],
  ["Priya pays Mina", 26000],
] as const;

const FACTS = [
  "Add people by name before they join. They pick their name when they open your link.",
  "Split equally, by percent or by exact amounts, with one payer or several.",
  "Comment on an expense, and see who changed what and when.",
  "Even does not move money. Pay each other your usual way, then record the payment.",
];

const column = "mx-auto w-full max-w-[1168px] px-5 lg:px-6";

export default function Landing() {
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD built from our own constants
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
      />
      <header className={`${column} flex min-h-17 items-center justify-between lg:min-h-21`}>
        <Wordmark />
        <ButtonLink tone="quiet" href="/sign-in">
          Sign in
        </ButtonLink>
      </header>
      <main>
        <div className={`${column} pt-8 pb-10 lg:pt-15 lg:pb-18`}>
          <h1 className="wide text-[clamp(48px,6.9vw,88px)] leading-[1] tracking-[-0.03em]">
            Split the bill.
            <br />
            See who owes whom.
          </h1>
          <div className="mt-6 flex flex-col gap-7 lg:mt-10 lg:flex-row lg:items-end lg:justify-between">
            <p className="max-w-[620px] text-lg text-muted leading-normal">
              Add what you paid and who it was for. Even works out the payments that settle the
              group. It is free, and friends join with a link.
            </p>
            <ButtonLink href="/sign-in?create">Start a group</ButtonLink>
          </div>
        </div>
        <Level />
        <div className={`${column} flex flex-col gap-18 py-16 lg:gap-30 lg:py-30`}>
          <Part
            title="Shares that add up to the bill"
            text="Most bills do not divide exactly. Even gives the leftover cents out one at a time, starting with whoever paid, so nobody has to fix the total by hand."
          >
            <SplitDemo />
          </Part>
          <Part
            title="A short list of payments"
            text="A week of dinners, trains and hotel nights becomes the few payments that settle it. Four people who share one currency never need more than three."
          >
            <ul>
              {PAYMENTS.map(([who, amount]) => (
                <li
                  key={who}
                  className="flex min-h-13 items-center justify-between gap-3 border-line border-b"
                >
                  {who}
                  <span className="tabular-nums">{formatMoney(amount, "KRW")}</span>
                </li>
              ))}
            </ul>
          </Part>
          <Part
            title="One balance for each currency"
            text="Pay in won one day and Hong Kong dollars the next. Even keeps them apart and never converts, so what you owe is what was on the receipt."
          >
            <div className="on-body rounded-slab p-5 lg:p-6">
              <Balances
                lines={[
                  { currency: "HKD", net: 128450, furthest: 128450 },
                  { currency: "KRW", net: -130500, furthest: 130500 },
                ]}
              />
            </div>
          </Part>
          <ul className="grid gap-x-16 gap-y-5 border-line border-t pt-10 text-[17px] leading-normal lg:grid-cols-2 lg:gap-y-7">
            {FACTS.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      </main>
      <footer className={`${column} flex flex-wrap gap-x-7 pb-10 font-medium`}>
        <a
          className="py-3 underline underline-offset-4"
          href="https://github.com/leetdavid/eslee-io"
        >
          Source on GitHub
        </a>
        <a className="py-3 underline underline-offset-4" href="https://eslee.io">
          Made by David Lee
        </a>
      </footer>
    </>
  );
}

function Part({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 lg:grid-cols-[1fr_460px] lg:items-start lg:gap-24">
      <div>
        <h2 className="wide text-balance text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">
          {title}
        </h2>
        <p className="mt-3.5 text-[17px] text-muted leading-normal lg:mt-4.5">{text}</p>
      </div>
      {children}
    </section>
  );
}
