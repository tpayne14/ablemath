import { useId } from "react";
import { MARK_BOX, RIBBONS, WORD, WORD_BOX, WORD_STOPS } from "./artwork";

/**
 * A color of the logo, lifted towards sky blue by `--mc-brand-lift` (tokens.css): not at all on a light page, enough on a
 * dark one that its deep blues still show.
 */
const lifted = (color: string) => ({
  stopColor: `color-mix(in oklab, ${color}, #8ec5ff var(--mc-brand-lift, 0%))`,
});

/** The AbleMath mark alone. A picture of nothing by default: where it stands for the app's name, give it a `title`. */
export function LogoMark({
  size = "1.75rem",
  title,
  className,
}: {
  size?: string;
  title?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <svg
      viewBox={MARK_BOX}
      height={size}
      data-color=""
      className={className}
      style={{ height: size, width: "auto", display: "block", flexShrink: 0 }}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      <defs>
        {RIBBONS.map((r, i) => (
          <linearGradient
            key={i}
            id={`${id}r${i}`}
            gradientUnits="userSpaceOnUse"
            x1={r.from[0]}
            y1={r.from[1]}
            x2={r.to[0]}
            y2={r.to[1]}
          >
            {r.stops.map(([at, color]) => (
              <stop key={at} offset={at} style={lifted(color)} />
            ))}
          </linearGradient>
        ))}
      </defs>
      {RIBBONS.map((r, i) => (
        <path key={i} d={r.d} fill={`url(#${id}r${i})`} />
      ))}
    </svg>
  );
}

/** The mark and the name side by side, read as "AbleMath". `size` is the mark's height; the name follows it. */
export function Logo({ size = "2rem", className = "" }: { size?: string; className?: string }) {
  const id = useId();
  return (
    <span
      role="img"
      aria-label="AbleMath"
      className={`inline-flex items-center ${className}`}
      style={{ gap: `calc(${size} * 0.3)` }}
    >
      <LogoMark size={size} />
      <svg
        viewBox={WORD_BOX}
        aria-hidden="true"
        data-color=""
        style={{ height: `calc(${size} * 0.56)`, width: "auto", display: "block", translate: `0 calc(${size} * 0.03)` }}
      >
        <defs>
          <linearGradient id={`${id}w`}>
            {WORD_STOPS.map(([at, color]) => (
              <stop key={at} offset={at} style={lifted(color)} />
            ))}
          </linearGradient>
        </defs>
        <path d={WORD} fill={`url(#${id}w)`} />
      </svg>
    </span>
  );
}
