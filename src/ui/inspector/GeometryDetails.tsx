import { Triangle } from "lucide-react";
import type { WorkspaceActions } from "../../doc/actions";
import { geometryTextSize } from "../../doc/factories";
import type { GeoBackground, Geometry } from "../../doc/types";
import { describeFigure, describeVertex, removedLabel } from "../../math/geoDescribe";
import { UNIT_OPTIONS } from "../geometry/units";
import { GEOMETRY_TEXT_SIZES } from "../../doc/factories";
import { TextSizeControl } from "./TextSizeControl";
import { isGuide, removeFigures } from "../../math/geoEdits";
import { figureName, figurePoints, pointsById } from "../../math/geoMeasure";
import { Button } from "../base";
import { CornerRow } from "../geometry/FigureTools";
import { ChoiceField } from "./ChoiceField";
import { Group } from "./Group";
import { RowDelete } from "./PieceRow";
import { Switch } from "../base/Switch";
import { rememberTextSize } from "../../settings/settings";

const ICON = 20;

/** The sizes of a geometry's letters, with the current size too if it's none of them (set in a file). */
function textSizeChoices(current: number) {
  const choices: { value: number; label?: string }[] = GEOMETRY_TEXT_SIZES.map((c) => ({
    value: c.value,
    label: c.label,
  }));
  return choices.some((c) => c.value === current) ? choices : [...choices, { value: current }];
}

const BACKGROUNDS: { value: GeoBackground; label: string }[] = [
  { value: "grid", label: "Unit grid" },
  { value: "dots", label: "Dots" },
  { value: "blank", label: "Blank" },
];

/** A geometry's look, in Details' Look section: its background, axes, units and the size of its letters. */
export function GeometryLook({ geometry, actions }: { geometry: Geometry; actions: WorkspaceActions }) {
  return (
    <>
      <ChoiceField
        label="Background"
        value={geometry.background}
        options={BACKGROUNDS}
        onChange={(background) => actions.setGeometryBackground(geometry.id, background)}
      />
      <Switch
        label="Show it on the board"
        title="Off, the shapes are drawn on the board on their own. On a blank background, this turns on a grid"
        checked={Boolean(geometry.backgroundOnBoard)}
        onCheckedChange={(on) => actions.setBackgroundOnBoard(geometry.id, on)}
        data-testid="geometry-background-on-board"
      />
      <Switch
        label="Bold axes"
        title="Draw the x and y axes dark and thick"
        checked={Boolean(geometry.axesBold)}
        onCheckedChange={(on) => actions.setAxesBold(geometry.id, on)}
        data-testid="geometry-axes-bold"
      />
      <ChoiceField
        label="Units"
        value={geometry.lengthUnit ?? ""}
        options={UNIT_OPTIONS}
        onChange={(unit) => actions.setLengthUnit(geometry.id, unit === "" ? null : unit)}
      />
      <TextSizeControl
        label="Text size"
        value={geometryTextSize(geometry)}
        options={textSizeChoices(geometryTextSize(geometry))}
        onChange={(size) => {
          rememberTextSize("geometry", size);
          actions.setGeometryTextSize(geometry.id, size);
        }}
      />
    </>
  );
}

/**
 * A geometry's details: Geometry mode, and each shape with its
 * corners' coordinates to type (y going up), so every shape can be placed and
 * reshaped without dragging. Each typed value is one undo step.
 */
export function GeometryDetails({
  geometry,
  actions,
  registerFirstField,
  onGeometry,
}: {
  geometry: Geometry;
  actions: WorkspaceActions;
  registerFirstField(el: HTMLElement | null): void;
  /** Opens it in Geometry mode. */
  onGeometry?(): void;
}) {
  const byId = pointsById(geometry);
  return (
    <div className="flex flex-col gap-4">
      {onGeometry ? (
        <Button
          variant="primary"
          icon={<Triangle size={ICON} />}
          onClick={onGeometry}
          className="self-start"
          ref={registerFirstField}
        >
          Open geometry
        </Button>
      ) : null}
      {geometry.figures.length ? null : <p className="m-0 text-(length:--mc-text-sm) text-muted">No shapes yet.</p>}
      {geometry.figures.map((figure) => {
        const name = figureName(figure, byId);
        return (
          <div key={figure.id} data-testid="geometry-figure">
            <Group
              heading={name}
              actions={
                <RowDelete
                  name={name}
                  onDelete={() =>
                    actions.setGeometryContent(
                      geometry.id,
                      removeFigures(geometry, [figure.id]),
                      removedLabel([figure], byId),
                    )
                  }
                />
              }
            >
              <p className="m-0 text-(length:--mc-text-sm) leading-snug text-muted">
                {describeFigure(figure, byId, geometry.lengthUnit)}.
              </p>
              {figurePoints(figure, byId).map((p) =>
                // A guide sets a constructed line's direction; a constructed point follows others.
                isGuide(p) ? null : p.rule ? (
                  <p key={p.id} className="m-0 text-(length:--mc-text-sm) leading-snug">
                    {describeVertex(geometry, p.id)}.
                  </p>
                ) : (
                  <CornerRow
                    key={p.id}
                    kind="Vertex"
                    point={p}
                    onMove={(to) => actions.moveGeoPoint(geometry.id, p.id, to)}
                  />
                ),
              )}
            </Group>
          </div>
        );
      })}
    </div>
  );
}
