import type { ComponentProps, ReactNode } from "react";

const TONES = {
  primary: "bg-ink text-ground w-full",
  outline: "border border-edge w-full",
  quiet: "bg-line",
  danger: "border border-danger text-danger",
};

export function Button({
  tone = "primary",
  ...props
}: ComponentProps<"button"> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-12 items-center justify-center gap-2.5 rounded-control px-5 font-semibold leading-tight transition-opacity hover:opacity-80 disabled:opacity-45 ${TONES[tone]}`}
    />
  );
}

export function TextButton(props: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="min-h-11 self-start font-semibold text-sm underline underline-offset-4 hover:no-underline disabled:opacity-45"
    />
  );
}

const focus = (element: HTMLElement | null) => element?.focus();

/** `isNew` is for a title that appears in place of the button somebody just pressed. */
export function Title({ isNew, children }: { isNew?: boolean; children: ReactNode }) {
  return (
    <h1
      {...(isNew && { ref: focus, tabIndex: -1 })}
      className="mt-18 font-bold text-[40px] leading-[1.05] tracking-[-0.045em] outline-none [overflow-wrap:anywhere] sm:mt-10"
    >
      {children}
    </h1>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-muted [overflow-wrap:anywhere]">{children}</p>;
}

export const Strong = ({ children }: { children: ReactNode }) => (
  <b className="font-semibold text-ink">{children}</b>
);

export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-danger text-sm">
      {children}
    </p>
  );
}

export function Field({
  label,
  problem,
  className = "h-12",
  ...props
}: ComponentProps<"input"> & { id: string; label: string; problem?: string | null }) {
  const problemId = `${props.id}-problem`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="font-semibold text-sm">
        {label}
      </label>
      <input
        {...props}
        {...(problem && { "aria-invalid": true, "aria-describedby": problemId })}
        className={`w-full rounded-control border border-edge bg-transparent px-3.5 aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-inset ${className}`}
      />
      {problem && <Problem id={problemId}>{problem}</Problem>}
    </div>
  );
}
