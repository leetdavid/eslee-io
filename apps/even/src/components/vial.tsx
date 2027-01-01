/** The level's vial. `at` is the bubble's place in percent: 50 is even. The words beside it say the same. */
export function Vial({ at }: { at: number }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-9 w-full overflow-hidden rounded-full border-5 border-print bg-fluid"
    >
      <span
        className="bubble absolute inset-y-[3px] w-[54px] rounded-full bg-bubble"
        style={{ left: `calc(${at}% - 27px)` }}
      />
      <span className="absolute inset-y-0 left-[calc(50%-35px)] w-0.5 bg-print" />
      <span className="absolute inset-y-0 left-[calc(50%+33px)] w-0.5 bg-print" />
    </div>
  );
}
