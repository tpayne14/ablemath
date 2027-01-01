import type { LucideProps } from "lucide-react";
import { forwardRef } from "react";

/**
 * Grid math's icon: a row of boxes with a pencil writing into it (the owner's pick, candidate C of
 * `docs/icons/grid-math-options.html`, 1 January 2027). It takes the props lucide-react's icons do, and stands
 * wherever one of them would.
 */
export const GridMathIcon = forwardRef<SVGSVGElement, LucideProps>(function GridMathIcon(
  { size = 24, strokeWidth = 2, color = "currentColor", children, ...rest },
  ref,
) {
  const width = Number(strokeWidth);
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <rect x="2" y="15" width="20" height="6" rx="1.5" />
      <path d="M8.67 15v6M15.33 15v6" />
      {/* The pencil is drawn at 55% size, so its line is thickened to stay close to the boxes'. */}
      <g transform="translate(6.5 .6) scale(.55)" strokeWidth={width * 1.6}>
        <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
        <path d="m15 5 4 4" />
      </g>
      {children}
    </svg>
  );
});
