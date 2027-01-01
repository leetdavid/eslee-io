import { Overview, Slab } from "@/components/frame";
import { Vial } from "@/components/vial";
import { cn } from "@/lib/cn";

const Bar = ({ className }: { className: string }) => (
  <div className={cn("rounded-md bg-sunk", className)} />
);

/** Home and a group while they load, in the shape of a balance and a list. */
export function OverviewSkeleton() {
  return (
    <Overview
      slab={
        <Slab className="lg:min-h-[300px] lg:pt-3">
          <div className="flex min-h-17 items-center lg:min-h-10">
            <div className="h-6 w-36 rounded-md bg-groove" />
          </div>
          <div className="mt-2 flex flex-col gap-2">
            <div className="h-5 w-24 rounded-md bg-groove" />
            <div className="mb-1 h-11 w-52 rounded-md bg-groove" />
            <Vial at={50} />
          </div>
        </Slab>
      }
    >
      <div
        role="status"
        aria-label="Loading"
        className="mx-auto flex w-full max-w-[616px] flex-col gap-4 px-5 pt-7 motion-safe:animate-pulse lg:max-w-none lg:px-0 lg:pt-2"
      >
        <Bar className="h-6 w-40" />
        <Bar className="h-12 w-full" />
        <Bar className="h-12 w-full" />
        <Bar className="mt-4 h-6 w-44" />
        <Bar className="h-12 w-full" />
        <Bar className="h-12 w-full" />
        <Bar className="h-12 w-full" />
      </div>
    </Overview>
  );
}

/** A form or an expense while it loads, under the bar every such screen has. */
export function SheetSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="mx-auto flex w-full max-w-[616px] flex-col gap-5 px-5 motion-safe:animate-pulse lg:max-w-[568px] lg:px-6 lg:pt-2"
    >
      <div className="flex min-h-14 items-center">
        <Bar className="h-5 w-40" />
      </div>
      <Bar className="h-20 w-full rounded-control" />
      <Bar className="h-12 w-full rounded-control" />
      <Bar className="h-12 w-full rounded-control" />
      <Bar className="h-12 w-full rounded-control" />
    </div>
  );
}
