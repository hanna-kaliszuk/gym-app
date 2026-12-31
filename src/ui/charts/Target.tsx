/** The rings of the target around 0, 0, as wide as in the chart of the goal. `hit`: with an arrow in it. The colours come from the styles. */
export function TargetRings({ hit }: { hit: boolean }) {
  return (
    <>
      <circle className="ring" r="22" />
      <circle className="gap" r="16" />
      <circle className="ring" r="10.5" />
      <circle className="gap" r="4" />
      {hit && (
        <>
          <path className="edge" d="M0 0L-27 -27" />
          <path d="M0 0L-27 -27M-20 -20v-9M-20 -20h-9M-26 -26v-8M-26 -26h-8" />
        </>
      )}
    </>
  );
}
