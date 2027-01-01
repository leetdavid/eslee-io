"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Where to go once a change is saved. Everything on screen was rendered from the old
 * data, so it all loads again. `isLeaving` stays true until the next screen is ready.
 */
export function useAfterSave() {
  const router = useRouter();
  const [isLeaving, startLeaving] = useTransition();
  return {
    isLeaving,
    goTo(href: string) {
      startLeaving(() => {
        router.replace(href);
        router.refresh();
      });
    },
    reload() {
      startLeaving(() => router.refresh());
    },
  };
}
