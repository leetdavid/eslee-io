import { cn } from "@/lib/cn";

/** The logo: a level's vial with the bubble between its lines. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={cn("size-7 flex-none", className)}>
      <rect className="fill-body" width="28" height="28" rx="7" />
      <rect className="fill-print" x="3" y="8" width="22" height="12" rx="6" />
      <rect className="fill-fluid" x="5" y="10" width="18" height="8" rx="4" />
      <rect className="fill-bubble" x="11" y="11" width="6" height="6" rx="3" />
      <path className="stroke-[1.5] stroke-print" d="M9.5 10v8M18.5 10v8" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Mark />
      <span className="wide text-[22px]">Even</span>
    </span>
  );
}
