import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  primary: "bg-ink text-ground",
  quiet: "bg-sunk text-ink",
  // On the yellow level, which has the same colors in both themes.
  print: "bg-print text-white",
  danger: "border border-owe text-owe",
  outline: "border border-edge bg-panel text-ink",
};

const button = (tone: keyof typeof TONES, className?: string) =>
  cn(
    "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-control px-5 text-center font-semibold",
    "transition-opacity hover:opacity-85 disabled:opacity-45",
    TONES[tone],
    className,
  );

type Tone = { tone?: keyof typeof TONES };

export function Button({ tone = "primary", className, ...props }: ComponentProps<"button"> & Tone) {
  return <button type="button" {...props} className={button(tone, className)} />;
}

export function ButtonLink({
  tone = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & Tone) {
  return <Link {...props} className={button(tone, className)} />;
}

/** Leaves for auth.eslee.io, and comes back to `next`. A `Link` would try to load that ahead. */
export function SignInLink(props: Tone & { next?: string; children: ReactNode }) {
  const { tone = "primary", next, children } = props;
  const href = next ? `/sign-in?${new URLSearchParams({ next })}` : "/sign-in";
  return (
    <a href={href} className={button(tone)}>
      {children}
    </a>
  );
}

export function Heading({ className, ...props }: ComponentProps<"h2">) {
  return <h2 {...props} className={cn("wide text-[21px] leading-tight", className)} />;
}

export const box =
  "w-full rounded-control border border-edge bg-panel px-3.5 aria-invalid:border-owe";
export const lines = "aria-invalid:ring-1 aria-invalid:ring-owe aria-invalid:ring-inset";

export type Labelled = { label: string; problem?: string | null };

export function Field({
  id,
  label,
  problem,
  children,
}: Labelled & { id: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={`${id}-label`} htmlFor={id} className="font-semibold text-sm">
        {label}
      </label>
      {children}
      {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
    </div>
  );
}

export const described = (id: string, problem?: string | null) =>
  problem ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {};

export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-owe text-sm">
      {children}
    </p>
  );
}

export function TextField({
  label,
  problem,
  id,
  className,
  ...props
}: ComponentProps<"input"> & Labelled & { id: string }) {
  return (
    <Field id={id} label={label} problem={problem}>
      <input
        {...props}
        {...described(id, problem)}
        id={id}
        className={cn(box, lines, "h-12", className)}
      />
    </Field>
  );
}

export function TextArea({
  label,
  problem,
  id,
  ...props
}: ComponentProps<"textarea"> & Labelled & { id: string }) {
  return (
    <Field id={id} label={label} problem={problem}>
      <textarea
        {...props}
        {...described(id, problem)}
        id={id}
        className={cn(box, lines, "min-h-21 resize-none py-3 [field-sizing:content]")}
      />
    </Field>
  );
}
