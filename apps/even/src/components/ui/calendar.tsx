"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ComponentProps, useEffect, useRef } from "react";
import { type DayButton, DayPicker } from "react-day-picker";
import { cn } from "@/lib/cn";

// shadcn/ui's Calendar in Even's colors: one month, to pick one day.

const nav = "grid size-10 place-items-center rounded-[10px] hover:bg-sunk";

function Calendar(props: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      showOutsideDays
      classNames={{
        root: "w-fit p-3",
        months: "relative",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous: nav,
        button_next: nav,
        month_caption: "mb-1.5 flex h-10 items-center justify-center",
        caption_label: "wide select-none",
        month_grid: "border-collapse",
        weekday: "h-8 w-10 select-none p-0 font-normal text-muted text-sm",
        day: "p-0",
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft aria-hidden="true" className="size-5" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-5" />
          ),
        DayButton: CalendarDayButton,
      }}
      {...props}
    />
  );
}

function CalendarDayButton({ day, modifiers, ...props }: ComponentProps<typeof DayButton>) {
  const ref = useRef<HTMLButtonElement>(null);
  // The arrow keys move the focus from day to day.
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);
  return (
    <button
      {...props}
      ref={ref}
      type="button"
      className={cn(
        "grid size-10 place-items-center rounded-[10px] tabular-nums",
        modifiers.selected
          ? "bg-ink font-bold text-panel"
          : modifiers.today
            ? "bg-sunk font-semibold"
            : "hover:bg-sunk",
        modifiers.outside && !modifiers.selected && "text-muted opacity-60",
      )}
    />
  );
}

export { Calendar };
