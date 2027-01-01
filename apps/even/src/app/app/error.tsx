"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { Message, Sheet } from "@/components/frame";
import { Button } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => console.error(error), [error]);
  return (
    <Sheet title="Even" back={{ href: "/app", label: "Your groups" }}>
      <div className="pt-9">
        <Message
          title="This did not load"
          text="Check your connection and try again. Nothing you saved is lost."
        >
          <Button
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
          >
            Try again
          </Button>
        </Message>
      </div>
    </Sheet>
  );
}
