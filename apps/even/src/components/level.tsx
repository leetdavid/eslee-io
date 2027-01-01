/** The whole spirit level, from one edge of the landing page to the other. */
export function Level() {
  return (
    <div className="overflow-x-clip" aria-hidden="true">
      <div className="level -mx-[2%] h-[clamp(112px,13.75vw,176px)]">
        <svg
          viewBox="0 0 1600 176"
          preserveAspectRatio="xMidYMid slice"
          className="block size-full"
          role="presentation"
        >
          <rect className="fill-body" width="1600" height="176" />
          <path className="fill-none stroke-[3] stroke-groove" d="M0 26h1600M0 150h1600" />
          <circle className="fill-print" cx="330" cy="88" r="46" />
          <circle className="fill-fluid" cx="330" cy="88" r="37" />
          <path className="stroke-[4] stroke-print" d="M293 76h74M293 100h74" />
          <rect className="fill-bubble" x="318" y="79" width="24" height="18" rx="9" />
          <rect className="fill-print" x="590" y="40" width="420" height="96" rx="48" />
          <rect className="fill-fluid" x="602" y="52" width="396" height="72" rx="36" />
          <rect
            className="level-bubble fill-bubble"
            x="745"
            y="60"
            width="110"
            height="56"
            rx="28"
          />
          <path className="stroke-[4] stroke-print" d="M732 52v72M868 52v72" />
          <g transform="rotate(45 1270 88)">
            <circle className="fill-print" cx="1270" cy="88" r="46" />
            <circle className="fill-fluid" cx="1270" cy="88" r="37" />
            <path className="stroke-[4] stroke-print" d="M1258 51v74M1282 51v74" />
            <rect className="fill-bubble" x="1261" y="76" width="18" height="24" rx="9" />
          </g>
        </svg>
      </div>
    </div>
  );
}
