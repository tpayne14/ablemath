import { colorName, HIGHLIGHTER_COLORS, STROKE_COLORS } from "../../doc/palette";
import type { ObjectStyle } from "../../doc/types";
import { useMediaQuery } from "../../settings/settings";
import { ToggleButton, Tooltip } from "../base";
import { ISLAND } from "../base/styles";
import { TOOL_INFO, TOOL_STYLE, type AppTool } from "../tools";
import { ColorSwatches, ControlGroup, Divider, FillChoice, TextSizeChoice, WidthChoices } from "./StyleControls";
import { ColorButton } from "./ColorButton";
import { FlyoutSwatches } from "./SelectionStyle";
import { isShapeTool, SHAPE_TOOLS } from "./shapeTools";
import { colorPatch } from "./styleHelpers";
import type { CanvasTool } from "../../canvas";

const STROKE_PICKS = STROKE_COLORS.slice(0, 5);

/**
 * What the Text tool places: a text box or a sticky note. Shown in the Text tool's bar, and alone while the Note tool
 * is in hand, so the dock needs only the one Text button.
 */
export function WritingChoice({ tool, onTool }: { tool: AppTool; onTool(tool: AppTool): void }) {
  return (
    <ControlGroup title="Place">
      {(["text", "note"] as const).map((t) => {
        const label = t === "text" ? "Text box" : "Sticky note";
        return (
          <Tooltip key={t} label={label} shortcut={TOOL_INFO[t].key}>
            <ToggleButton
              variant="quiet"
              pressed={tool === t}
              aria-label={label}
              data-testid={`writing-${t}`}
              onPressedChange={() => onTool(t)}
              className="flex-col gap-1 px-1!"
            >
              <span aria-hidden="true">{TOOL_INFO[t].icon}</span>
              <span className="hidden text-(length:--mc-text-sm) names:block">{label}</span>
            </ToggleButton>
          </Tooltip>
        );
      })}
    </ControlGroup>
  );
}

/** The Note tool's flyout: just above the dock, with the choice between a text box and a sticky note. */
export function NoteFlyout({ onTool }: { onTool(tool: AppTool): void }) {
  return (
    <div
      role="group"
      aria-label="Note tool"
      data-testid="note-flyout"
      data-floating-bar=""
      className={`${ISLAND} max-w-full overflow-x-auto`}
    >
      <WritingChoice tool="note" onTool={onTool} />
    </div>
  );
}

export interface ToolStyleBarProps {
  /** The drawing tool in hand: Pen, Highlighter, Text or a shape. */
  tool: AppTool;
  /** The style new drawings get (the Highlighter has its own). */
  style: Pick<ObjectStyle, "stroke" | "fill" | "strokeWidth">;
  onStyle(patch: Partial<ObjectStyle>): void;
  onTool(tool: AppTool): void;
  /** Show swatches as they look on a dark canvas. */
  dark: boolean;
  /** The size the next text box starts at. */
  textSize: number;
  onTextSize(size: number): void;
}

/**
 * Colors, widths, fill, and for shapes their kinds, for the drawing tool in hand (Compact UI, Step 4): a
 * floating island centered just above the dock, as in the design's Dock-Pen and Dock-Shapes. It reads and
 * writes the style new drawings get; once something is selected the contextual bar has the same controls.
 */
export function ToolStyleBar({ tool, style, onStyle, onTool, dark, textSize, onTextSize }: ToolStyleBarProps) {
  const phone = useMediaQuery("(width < 48rem)");
  const narrow = useMediaQuery("(width < 70rem)");
  const parts = TOOL_STYLE[tool as CanvasTool];
  if (!parts) return null;
  const highlighter = tool === "highlighter";
  const shape = isShapeTool(tool);
  // The shapes' bar is the longest: it has room for a row of colors only on a wide window, and Text's only off a phone.
  const tight = narrow && (shape || (phone && tool === "text"));
  const colors = {
    picks: highlighter ? HIGHLIGHTER_COLORS : STROKE_PICKS,
    row: highlighter ? ("highlighter" as const) : ("stroke" as const),
    value: style.stroke,
    // The highlighter's swatches always show their own colors; the board dims them on a dark canvas.
    dark: dark && !highlighter,
    onPick: (stroke: string) => onStyle(colorPatch({ stroke: style.stroke, fill: style.fill }, stroke)),
  };
  return (
    <div
      role="group"
      aria-label={`${shape ? "Shapes" : TOOL_INFO[tool].label} style`}
      data-testid="style-bar"
      data-floating-bar=""
      data-anim="rise"
      className={`${ISLAND} max-w-full overflow-x-auto min-[48rem]:flex-wrap min-[48rem]:justify-center`}
    >
      {shape ? (
        <>
          <ControlGroup title="Shape">
            {SHAPE_TOOLS.map((t) => (
              <Tooltip key={t} label={TOOL_INFO[t].label} shortcut={TOOL_INFO[t].key}>
                <ToggleButton
                  variant="quiet"
                  pressed={tool === t}
                  aria-label={TOOL_INFO[t].label}
                  onPressedChange={() => onTool(t)}
                  className="flex-col gap-1 px-1!"
                >
                  <span aria-hidden="true">{TOOL_INFO[t].icon}</span>
                  <span className="hidden text-(length:--mc-text-sm) names:block">{TOOL_INFO[t].label}</span>
                </ToggleButton>
              </Tooltip>
            ))}
          </ControlGroup>
          <Divider />
        </>
      ) : null}
      {tool === "text" ? (
        <>
          <WritingChoice tool={tool} onTool={onTool} />
          <Divider />
        </>
      ) : null}
      {parts.stroke ? (
        tight ? (
          // The same one Color button as in the bar over a selection, so that every choice is in sight.
          <ColorButton dark={colors.dark} swatch={style.stroke} valueName={colorName(style.stroke)}>
            <FlyoutSwatches {...colors} />
          </ColorButton>
        ) : (
          <ColorSwatches {...colors} />
        )
      ) : null}
      {/* The colors together (line, then fill), then the width. */}
      {parts.fill ? <FillChoice fill={style.fill} stroke={style.stroke} onPick={(fill) => onStyle({ fill })} /> : null}
      {parts.width ? (
        <>
          {/* A phone is just wide enough for every choice without this line. */}
          {phone && shape ? null : <Divider />}
          <WidthChoices value={style.strokeWidth} one={phone} onPick={(strokeWidth) => onStyle({ strokeWidth })} />
        </>
      ) : null}
      {tool === "text" ? (
        <>
          <Divider />
          <TextSizeChoice size={textSize} onPick={onTextSize} />
        </>
      ) : null}
    </div>
  );
}
