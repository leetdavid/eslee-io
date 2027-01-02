"use client";

import type { ComponentProps } from "react";
import type { Option } from "@/components/pickers";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * A list of choices on a device with a mouse or trackpad. Everything else goes to the closed
 * field, which the caller gives the look of the native control.
 *
 * A default export, because `pickers.tsx` loads this file only where it is used.
 */
export default function DesktopSelect(
  props: Omit<ComponentProps<typeof SelectTrigger>, "value" | "onChange"> & {
    value: string;
    onChange: (value: string) => void;
    options: Option[];
    placeholder?: string;
    /** What the closed field says, when that is not the chosen option's own words. */
    shown?: string;
    listClassName: string;
  },
) {
  const { value, onChange, options, placeholder, shown, listClassName, ...trigger } = props;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger {...trigger}>
        <SelectValue placeholder={placeholder}>{shown}</SelectValue>
      </SelectTrigger>
      <SelectContent className={listClassName}>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
