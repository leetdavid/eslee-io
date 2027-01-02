"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** A moment in the reader's own time zone, which only their browser knows. `dayOnly` leaves the time out. */
export function LocalTime({ at, dayOnly }: { at: Date; dayOnly?: boolean }) {
  const isHere = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const text = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(dayOnly ? {} : { hour: "2-digit", minute: "2-digit" }),
    timeZone: isHere ? undefined : "UTC",
  }).format(at);
  // Until then the line keeps its place without showing another zone's time.
  return (
    <time dateTime={at.toISOString()} className={isHere ? undefined : "invisible"}>
      {text}
    </time>
  );
}
