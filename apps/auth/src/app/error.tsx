"use client";

import { Down } from "@/components/down";
import { Button } from "@/components/ui";

export default function ErrorPage() {
  return (
    <>
      <Down />
      <div className="mt-7 flex">
        <Button tone="quiet" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </>
  );
}
