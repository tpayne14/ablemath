import { Keyboard } from "lucide-react";
import { CLASSES_ON } from "../../classesOn";
import { GRAPH_SOUND_LENGTHS, useSettings, type GeometryMeasurements } from "../../settings/settings";
import { Button } from "../base";
import { Choice, SettingRow } from "../shell/settingRows";
import { Group, Note, Row, SwitchRow } from "./parts";

const MATH_KEYBOARD = {
  auto: "The big keys come up when switch scanning or dwell is on.",
  standard: "The keyboard that comes with the math box, even with switch scanning or dwell on.",
  big: "A large keyboard with ABC, 123 and Math tabs, and a key for each step while solving. It types into text boxes too, and a switch or dwell can press every key.",
} as const;

/** Settings → Keyboard: the keys of the device's own keyboard, and the math keyboard on the screen. */
export function KeyboardSettings({ onShortcuts }: { onShortcuts?(): void }) {
  const settings = useSettings();
  return (
    <Group>
      <SwitchRow
        label="Single-letter tool shortcuts"
        description="Press a tool's first letter to pick it, like R for Rectangle. Turn off if you use speech recognition or press letters by accident."
        checked={settings.letterShortcuts}
        onCheckedChange={(letterShortcuts) => settings.update({ letterShortcuts })}
      />
      <SwitchRow
        label="Key hints"
        description="A quiet line at the top of the board saying how to use the tool or editor you're in."
        checked={settings.keyHints}
        onCheckedChange={(keyHints) => settings.update({ keyHints })}
      />
      <Row>
        <Choice
          name="On-screen math keyboard"
          caption={MATH_KEYBOARD[settings.mathKeyboard]}
          value={settings.mathKeyboard}
          onChange={(mathKeyboard) => settings.update({ mathKeyboard })}
          options={[
            { value: "auto", label: "Auto", name: "Automatic" },
            { value: "standard", label: "Standard" },
            { value: "big", label: "Big keys" },
          ]}
        />
      </Row>
      <SwitchRow
        label="Suggestions above the big keyboard"
        description="Offers the closing bracket, the likely next symbol and, while solving, the next step. Worked out on this device: nothing is stored or sent."
        checked={settings.mathSuggestions}
        onCheckedChange={(mathSuggestions) => settings.update({ mathSuggestions })}
      />
      {onShortcuts ? (
        <Row>
          <SettingRow name="Every key and voice command">
            {() => (
              <Button icon={<Keyboard size={20} />} onClick={onShortcuts}>
                See all shortcuts
              </Button>
            )}
          </SettingRow>
        </Row>
      ) : null}
    </Group>
  );
}

/** Settings → Board and drawing. */
export function DrawingSettings() {
  const settings = useSettings();
  return (
    <Group>
      <SwitchRow
        label="Only a stylus draws"
        description="Once you use a stylus, fingers move and zoom the board, so a resting hand leaves no marks. Off, fingers draw too."
        checked={settings.stylusOnly}
        onCheckedChange={(stylusOnly) => settings.update({ stylusOnly })}
      />
      <SwitchRow
        label="Snap to grid"
        description="Objects land on the gridlines as you move, draw or resize them, while the grid is shown (Ctrl + '). Hold Alt to turn it off for one drag."
        checked={settings.snapToGrid}
        onCheckedChange={(snapToGrid) => settings.update({ snapToGrid })}
      />
      <SwitchRow
        label="Show wires"
        description="The dashed lines between connected points. Hidden, the connections still work."
        checked={settings.showWires}
        onCheckedChange={(showWires) => settings.update({ showWires })}
      />
      <SwitchRow
        label="Show wire letters"
        description="A letter at each end of a wire, so matching ends are clear where wires cross."
        checked={settings.showWireLetters}
        onCheckedChange={(showWireLetters) => settings.update({ showWireLetters })}
      />
    </Group>
  );
}

const MEASURED: Record<GeometryMeasurements, string> = {
  ready: "Shapes from the shape menu show their sides and angles. Polygons drawn corner by corner don't.",
  all: "Every new shape shows its sides and angles.",
  none: "No new shape shows them. In Geometry mode, the faint + by a side or an angle writes it in.",
};

/** Settings → Graphs and geometry. */
export function GraphSettings() {
  const settings = useSettings();
  return (
    <>
      <Group heading="Graph sounds">
        <Row>
          <Choice
            name="Time to play a graph"
            caption="Graph sounds are made on this device, and play only when you press Play or explore a graph."
            value={settings.graphSoundSeconds}
            onChange={(graphSoundSeconds) => settings.update({ graphSoundSeconds })}
            options={GRAPH_SOUND_LENGTHS}
          />
        </Row>
        <SwitchRow
          label="Say each point aloud while exploring a graph"
          description="In the reading voice. Turn off if a screen reader already reads them."
          checked={settings.sayPoints}
          onCheckedChange={(sayPoints) => settings.update({ sayPoints })}
        />
      </Group>
      <Group heading="Geometry">
        <Row>
          <Choice<GeometryMeasurements>
            name="Measurements on new shapes"
            caption={MEASURED[settings.geometryMeasurements]}
            value={settings.geometryMeasurements}
            onChange={(geometryMeasurements) => settings.update({ geometryMeasurements })}
            options={[
              { value: "ready", label: "Ready-made" },
              { value: "all", label: "All" },
              { value: "none", label: "None" },
            ]}
          />
        </Row>
        <SwitchRow
          label="Snap to right angles"
          description="While a corner is dragged, an angle within 2 degrees of 90 becomes exactly 90."
          checked={settings.snapRightAngles}
          onCheckedChange={(snapRightAngles) => settings.update({ snapRightAngles })}
        />
      </Group>
    </>
  );
}

/** Settings → Step by step: what solving shows, chosen by a teacher. */
export function SolvingSettings() {
  const settings = useSettings();
  return (
    <>
      <Group>
        <SwitchRow
          label="Show right or wrong marks"
          description="A green check or a red X beside each line. Off, Check still accepts the line and shows no mark."
          checked={settings.solveMarks}
          onCheckedChange={(solveMarks) => settings.update({ solveMarks })}
        />
        <SwitchRow
          label="Allow hints"
          description="A Hint button that says where to look, then the move to make, then the next line."
          checked={settings.solveHints}
          onCheckedChange={(solveHints) => settings.update({ solveHints })}
        />
      </Group>
      <Note>{CLASSES_ON ? "For teachers. These will move to class settings." : "For teachers."}</Note>
    </>
  );
}
