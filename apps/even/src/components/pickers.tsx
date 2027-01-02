"use client";

import { ChevronDown } from "lucide-react";
import { Component, lazy, type ReactNode, Suspense } from "react";
import { box, described, Field, type Labelled, lines } from "@/components/ui";
import { useFinePointer } from "@/components/use-fine-pointer";
import { cn } from "@/lib/cn";

export type Option = { value: string; label: string };

// A device with a mouse or trackpad gets Even's own list and calendar. Phones and tablets keep
// the system's pickers, and so does the page the server sends. The closed field has the same box
// both ways, so nothing moves when one takes the place of the other. A closed list also looks the
// same. A closed date does not: the native field writes the day the browser's way, with its own icon.
//
// Phones never download the list and the calendar: each is loaded when a desktop first shows it.
export const DesktopSelect = lazy(() => import("@/components/desktop-select"));
const DesktopDate = lazy(() => import("@/components/desktop-date"));

/**
 * The desktop control, with the native one in its place while it loads and when it cannot load
 * or breaks. A page left open over a deploy asks for a file that is gone, for one.
 */
export class Desktop extends Component<{ native: ReactNode; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    const { native, children } = this.props;
    return this.state.failed ? native : <Suspense fallback={native}>{children}</Suspense>;
  }
}

// 13px and the 1px border put the chevron where the native field has it.
const closed = "flex h-12 items-center gap-2.5 pr-[13px] text-left [&>svg]:size-5";

export function SelectField(
  props: Labelled & {
    id: string;
    value: string;
    onChange: (value: string) => void;
    options: Option[];
    /** What an empty field says. Nobody can choose it. */
    placeholder?: string;
  },
) {
  const { id, label, problem, value, onChange, options, placeholder } = props;
  const isDesktop = useFinePointer();
  const native = (
    <span className="relative">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...described(id, problem)}
        className={cn(box, lines, "h-12 appearance-none truncate pr-11")}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        <NativeOptions options={options} />
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-3.5 right-3.5 size-5"
      />
    </span>
  );
  return (
    <Field id={id} label={label} problem={problem}>
      {isDesktop ? (
        <Desktop native={native}>
          <DesktopSelect
            id={id}
            {...described(id, problem)}
            className={cn(box, lines, closed)}
            listClassName="w-(--radix-select-trigger-width)"
            value={value}
            onChange={onChange}
            options={options}
            placeholder={placeholder}
          />
        </Desktop>
      ) : (
        native
      )}
    </Field>
  );
}

export function NativeOptions({ options }: { options: Option[] }) {
  return options.map((option) => (
    // The browser and the server may know a currency by slightly different names.
    <option key={option.value} value={option.value} suppressHydrationWarning>
      {option.label}
    </option>
  ));
}

/** A calendar day, "2026-12-14". There is no time. */
export function DateField(
  props: Labelled & { id: string; value: string; onChange: (day: string) => void },
) {
  const { id, label, problem, value, onChange } = props;
  const isDesktop = useFinePointer();
  const native = (
    <input
      id={id}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      {...described(id, problem)}
      className={cn(box, lines, "h-12")}
    />
  );
  return (
    <Field id={id} label={label} problem={problem}>
      {isDesktop ? (
        <Desktop native={native}>
          <DesktopDate
            id={id}
            // A button is named by its label alone, so the day has to be part of the name.
            aria-labelledby={`${id}-label ${id}`}
            {...described(id, problem)}
            className={cn(box, lines, closed)}
            value={value}
            onChange={onChange}
          />
        </Desktop>
      ) : (
        native
      )}
    </Field>
  );
}
