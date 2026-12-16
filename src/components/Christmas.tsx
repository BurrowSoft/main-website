// The Christmas look's drawings (when it shows: lib/christmas.ts). All decoration: hidden from screen readers, no taps, no layout.

const LIGHTS = ["#4F46E5", "#F2A07B", "#116E99", "#F3C24F"];
const WIRE = "#64748B";

/** A string of small lights along the top edge of its (positioned) parent: 22 px high, over the padding there. */
export function LightString() {
  return (
    <svg aria-hidden="true" data-testid="christmas-lights" className="pointer-events-none absolute inset-x-0 top-0 h-[22px] w-full print:hidden">
      <defs>
        <pattern id="christmas-lights" width="176" height="22" patternUnits="userSpaceOnUse">
          <path d="M0 2 Q44 13 88 2 Q132 13 176 2" fill="none" stroke={WIRE} strokeWidth="1.2" />
          {LIGHTS.map((colour, i) => (
            <g key={colour} transform={`translate(${22 + i * 44} 6)`} fill={colour}>
              <circle cy="6" r="8" opacity="0.2" />
              <rect x="-1.5" y="-0.5" width="3" height="3" fill={WIRE} />
              <ellipse cy="6" rx="2.8" ry="4" />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="22" fill="url(#christmas-lights)" />
    </svg>
  );
}

// x in % of the width, y in px. In the space above the text, and beside it where the page has side room (xl). On phones the
// headline starts at 56, so there every flake ends by 48: two of them have a higher place of their own.
const FLAKES: { x: number; y: number; size: number; at?: string }[] = [
  { x: 4, y: 34, size: 14 },
  { x: 17, y: 58, size: 10, at: "hidden sm:block" },
  { x: 31, y: 30, size: 11 },
  { x: 68, y: 36, size: 12 },
  { x: 83, y: 26, size: 10 },
  { x: 94, y: 56, size: 15, at: "hidden sm:block" },
  { x: 2, y: 190, size: 16, at: "hidden xl:block" },
  { x: 5, y: 330, size: 12, at: "hidden xl:block" },
  { x: 2.5, y: 460, size: 14, at: "hidden xl:block" },
  { x: 95, y: 180, size: 12, at: "hidden xl:block" },
  { x: 97, y: 310, size: 16, at: "hidden xl:block" },
  { x: 94.5, y: 450, size: 13, at: "hidden xl:block" },
  { x: 17, y: 37, size: 10, at: "sm:hidden" },
  { x: 94, y: 33, size: 15, at: "sm:hidden" },
];

/** A few thin snowflakes behind the first screen. They drift in once, for under 5 seconds, then rest (globals.css): movement that
 * went on would need a pause button (WCAG 2.2.2). With reduced motion they are simply there. */
export function Snowflakes() {
  return (
    <div aria-hidden="true" data-testid="christmas-snow" className="pointer-events-none absolute inset-0 overflow-hidden text-indigo-300 print:hidden">
      {FLAKES.map(({ x, y, size, at }, i) => (
        <svg
          key={i}
          viewBox="-7 -7 14 14"
          width={size}
          height={size}
          className={`christmas-flake absolute ${at ?? ""}`}
          style={{ left: `${x}%`, top: y, animationDelay: `${(i % 4) * 0.1}s` }}
        >
          <path d="M0 -6V6M-5.2 -3L5.2 3M-5.2 3L5.2 -3" fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  );
}

/** The app icon's Santa hat, in the icon's own units: its brim is 20 wide, centred on x 42.5, its top at y 33.2. The trim's edge is 1 px at any size: it has to show on the white header. */
function Hat() {
  return (
    <>
      <path d="M34.5 35.5 C37 27 44 22.5 51 21.5 C55 21 58 22.5 59.5 25 C56 24.6 53.5 26 52 29 L50.5 35.5 Z" fill="#D93D4A" />
      <rect x="32.5" y="33.2" width="20" height="5.2" rx="2.6" fill="#FFFFFF" stroke="#978BB0" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <circle cx="60" cy="25.6" r="2.9" fill="#FFFFFF" stroke="#978BB0" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </>
  );
}

/** The hat on the mole of logo-header.png (357 x 83), which stays as it is: laid over the image by its (positioned) parent. */
export function MoleHat() {
  return (
    <svg aria-hidden="true" data-testid="christmas-hat" viewBox="0 0 357 83" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible print:hidden">
      <g transform="translate(63.5 16) scale(2.6) translate(-42.5 -33.2)">
        <Hat />
      </g>
    </svg>
  );
}
