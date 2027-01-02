import { useId } from "react";
import { THEME_COLORS } from "../../design/themeColors";
import type { ResolvedTheme, ThemeSetting } from "../../settings/settings";

const W = 132;
const H = 78;

/** The board in one theme: its dots, a graph, a line of writing, the logo's corner and the tools along the bottom. */
function Scene({ theme }: { theme: ResolvedTheme }) {
  const c = THEME_COLORS[theme];
  const dots = [];
  for (let x = 6; x < W; x += 12) for (let y = 7; y < H; y += 12) dots.push(`M${x} ${y}h.01`);
  return (
    <>
      <rect width={W} height={H} fill={c.bg} />
      <path d={dots.join("")} stroke={c.dot} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M44 52H112M62 20V58" stroke={c.border} strokeWidth={1.2} strokeLinecap="round" />
      <path d="M52 26Q76 76 100 24" fill="none" stroke={c.accent} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M14 34H34M14 42H28" stroke={c.fg} strokeWidth={2.8} strokeLinecap="round" />
      <rect x={6} y={6} width={30} height={12} rx={4} fill={c.raised} stroke={c.line} />
      <circle cx={13} cy={12} r={2.6} fill={c.accent} />
      <path d="M19 12H30" stroke={c.border} strokeWidth={2} strokeLinecap="round" />
      <rect x={40} y={61} width={52} height={13} rx={4.5} fill={c.raised} stroke={c.line} />
      <rect x={42.5} y={63.5} width={8} height={8} rx={2.4} fill={c.accent} />
      <path d="M58 67.5h3M68 67.5h3M78 67.5h3M86 67.5h1" stroke={c.fg} strokeWidth={2.4} strokeLinecap="round" />
    </>
  );
}

/** What a theme looks like, small. Auto is light and dark, either side of a slant. */
export function ThemePicture({ theme }: { theme: ThemeSetting }) {
  const id = useId();
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full rounded-[calc(var(--mc-radius)-0.1875rem)] outline-1 outline-solid outline-line"
    >
      {theme === "system" ? (
        <>
          <clipPath id={id}>
            <path d={`M${W * 0.62} 0H${W}V${H}H${W * 0.38}Z`} />
          </clipPath>
          <Scene theme="light" />
          <g clipPath={`url(#${id})`}>
            <Scene theme="dark" />
          </g>
        </>
      ) : (
        <Scene theme={theme} />
      )}
    </svg>
  );
}
