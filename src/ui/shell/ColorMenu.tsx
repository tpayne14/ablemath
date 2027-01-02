import { colorName } from "../../doc/palette";
import type { MouseEventHandler } from "react";
import { Menu, type MenuItem, type MenuProps } from "../base";

/** A round color chip: the color itself, or hatching for "none or mixed". Decorative: the words are on its button. */
export const Swatch = ({ color, look = "solid" }: { color: string | null; look?: SwatchLook }) => (
  <span
    aria-hidden="true"
    // A color shows as the board draws it, in the dark themes too.
    className={`relative block size-5 rounded-full border border-solid border-black/25 ${color ? "mc-as-drawn" : ""}`}
    style={
      color
        ? look === "open"
          ? { background: "#fff", border: `4px solid ${color}` }
          : { background: color }
        : { background: "repeating-linear-gradient(135deg, var(--mc-muted) 0 3px, var(--mc-bg) 3px 6px)" }
    }
  >
    {look === "dashed" ? (
      // Three dashes across it: a dashed line, whatever its color.
      <span className="absolute inset-x-[2px] top-1/2 h-[2.5px] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fff_0_3px,transparent_3px_5.5px)]" />
    ) : null}
  </span>
);

/** How what has the color is drawn: a solid line or filled dot, a dashed line, or an open circle. */
export type SwatchLook = "solid" | "dashed" | "open";

export type ColorMenuProps = Pick<MenuProps, "align" | "preferAbove" | "beside" | "avoid" | "id" | "disabled"> & {
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
  "data-testid"?: string;
  /** The colors to choose from. */
  colors: readonly string[];
  /** The current color; null for "mixed" (several things with different colors). */
  color: string | null;
  /** What the button is called before the color: "Color" gives "Color: blue". */
  label?: string;
  onPick(color: string): void;
  /** How it is drawn now, shown on the button too. */
  look?: SwatchLook;
  /** What else the same menu changes (solid or dashed, closed or open): after the colors. */
  more?: readonly MenuItem[];
};

/**
 * One button showing the current color as a swatch, named "Color: blue", that opens a menu of the colors, each named,
 * with a check on the current one (docs/design-system.md, section 9). The geometry shape bar's Color and a graph
 * function's swatch are this. What is drawn can have its look (solid or dashed) in the same menu: one place for how it looks. A color that isn't on the list (from a file) is added to it, so it can show as chosen.
 */
export function ColorMenu({ colors, color, label = "Color", onPick, look, more = [], ...rest }: ColorMenuProps) {
  const all = color && !colors.includes(color) ? [...colors, color] : colors;
  const items: MenuItem[] = all.map((c) => ({
    label: colorName(c),
    icon: <Swatch color={c} />,
    check: { on: color === c },
    onSelect: () => onPick(c),
  }));
  return (
    <Menu
      variant="quiet"
      {...rest}
      iconOnly
      icon={<Swatch color={color} look={look} />}
      aria-label={`${label}: ${color ? colorName(color) : "mixed"}`}
      items={[...items, ...more]}
    />
  );
}
