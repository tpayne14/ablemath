import type { ReactNode } from "react";
import type { TemplateId } from "../doc/templates";

/** What each template looks like, in a few lines on a 24-unit square (as the other icons are drawn). */
const DRAWN: Record<TemplateId, ReactNode> = {
  coordinatePlane: <path d="M12 3v18M3 12h18M10 5l2-2 2 2M19 10l2 2-2 2" />,
  graphPaper: (
    <>
      <rect x={3} y={3} width={18} height={18} rx={2} />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
    </>
  ),
  numberLine: <path d="M2 12h20M6 9v6M12 9v6M18 9v6" />,
  frayer: (
    <>
      <path d="M11 3H4.5A1.5 1.5 0 0 0 3 4.5V11M13 3h6.5A1.5 1.5 0 0 1 21 4.5V11M3 13v6.5A1.5 1.5 0 0 0 4.5 21H11M21 13v6.5a1.5 1.5 0 0 1-1.5 1.5H13" />
      <ellipse cx={12} cy={12} rx={5} ry={3} />
      <path d="M12 3v6M12 15v6M3 12h4M17 12h4" />
    </>
  ),
  cornell: (
    <>
      <rect x={3} y={3} width={18} height={18} rx={2} />
      <path d="M9 3v12M3 15h18" />
    </>
  ),
};

/** A template's picture: an icon in a menu, or larger in the gallery, its lines as thin at either size. */
export function TemplateIcon({ id, size = 20, line = 2 }: { id: TemplateId; size?: number; line?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={(line * 24) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWN[id]}
    </svg>
  );
}
