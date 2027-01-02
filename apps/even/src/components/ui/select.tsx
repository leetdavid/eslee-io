"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

// shadcn/ui's Select in Even's colors, without the parts Even does not use.

const Select = SelectPrimitive.Root;
const SelectValue = SelectPrimitive.Value;

/** The closed field. The caller gives it the look of the native control it stands in for. */
function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      {...props}
      className={cn("flex items-center text-left [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate", className)}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown aria-hidden="true" className="flex-none" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

const scroll = "flex h-6 flex-none items-center justify-center text-muted";

/** The open list, under its field. A long one scrolls. */
function SelectContent({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position="popper"
        align="start"
        sideOffset={6}
        {...props}
        className={cn(
          "popup max-h-[min(20rem,var(--radix-select-content-available-height))]",
          className,
        )}
      >
        <SelectPrimitive.ScrollUpButton className={scroll}>
          <ChevronUp aria-hidden="true" className="size-4" />
        </SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className={scroll}>
          <ChevronDown aria-hidden="true" className="size-4" />
        </SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      {...props}
      className="flex min-h-10 cursor-pointer select-none items-center justify-between gap-3 rounded-lg px-2.5 outline-none data-[highlighted]:bg-sunk [&>span]:truncate"
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator asChild>
        <Check aria-hidden="true" strokeWidth={2.5} className="size-[18px] flex-none" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
