"use client";

import { ChevronDown } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDayWithYear, isDay, localDate, today, weekStartsOn } from "@/lib/dates";

/**
 * A calendar under a date field, on a device with a mouse or trackpad. Everything else goes to
 * the closed field.
 *
 * A default export, because `pickers.tsx` loads this file only where it is used.
 */
export default function DesktopDate(
  props: Omit<ComponentProps<typeof PopoverTrigger>, "value" | "onChange"> & {
    value: string;
    onChange: (day: string) => void;
  },
) {
  const { value, onChange, ...trigger } = props;
  const [isOpen, setIsOpen] = useState(false);
  const picked = isDay(value) ? localDate(value) : undefined;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger {...trigger}>
        <span className="min-w-0 flex-1 truncate">{picked && formatDayWithYear(value)}</span>
        <ChevronDown aria-hidden="true" className="flex-none" />
      </PopoverTrigger>
      <PopoverContent aria-label="Choose a date">
        <Calendar
          mode="single"
          required
          autoFocus
          selected={picked}
          defaultMonth={picked}
          weekStartsOn={weekStartsOn(navigator.language)}
          onSelect={(date) => {
            onChange(today(date));
            setIsOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
