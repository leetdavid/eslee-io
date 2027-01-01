"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Coming back to the tab or the app shows what other people changed in the meantime. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let leftAt = Date.now();
    const onChange = () => {
      if (document.visibilityState === "hidden") leftAt = Date.now();
      else if (Date.now() - leftAt > 5_000) router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
