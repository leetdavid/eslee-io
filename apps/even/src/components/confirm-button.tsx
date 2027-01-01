"use client";

import { type ReactNode, useId, useRef } from "react";
import { Button, Problem } from "@/components/ui";

/** A button for something that cannot be undone. It asks once, in the browser's own dialog. */
export function ConfirmButton(props: {
  label: string;
  question: string;
  text: string;
  isPending: boolean;
  problem?: string | null;
  onConfirm: () => void;
  trigger: (open: () => void) => ReactNode;
}) {
  const { label, question, text, isPending, problem, onConfirm, trigger } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  function open() {
    dialog.current?.showModal();
    // A dialog starts on its first button, and a second press of Enter should not confirm.
    cancel.current?.focus();
  }

  return (
    <>
      {trigger(open)}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(420px,calc(100vw-40px))] rounded-slab bg-ground p-6 text-ink"
      >
        <h2 id={titleId} className="wide text-[21px] leading-tight [overflow-wrap:anywhere]">
          {question}
        </h2>
        <p className="mt-2 text-muted">{text}</p>
        {problem && (
          <div className="mt-4">
            <Problem>{problem}</Problem>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Button tone="danger" disabled={isPending} onClick={onConfirm}>
            {label}
          </Button>
          <Button ref={cancel} tone="quiet" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
        </div>
      </dialog>
    </>
  );
}
