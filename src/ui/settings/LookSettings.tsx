import { THEMES, useSettings, type MotionSetting } from "../../settings/settings";
import { SegmentedControl } from "../base";
import { changeLook } from "../shell/changeLook";
import { ButtonSizeRow, Choice, FontRow, SettingRow, TextSizeRow } from "../shell/settingRows";
import { Group, Row, SwitchRow } from "./parts";
import { ThemePicture } from "./ThemePicture";

const THEME_CARDS = THEMES.map((t) => ({ ...t, picture: <ThemePicture theme={t.value} /> }));

const MOTIONS: readonly { value: MotionSetting; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "reduce", label: "Reduced" },
  { value: "full", label: "Full" },
];

/** Settings → Look and text: the theme (as pictures of it), then everything about how text, buttons and motion look. */
export function LookSettings() {
  const { theme, motion, colorTerms, update } = useSettings();
  return (
    <Group>
      <Row>
        <SettingRow name="Theme">
          {(labelId) => (
            <SegmentedControl
              aria-labelledby={labelId}
              className="seg grid! w-full grid-cols-4 max-md:grid-cols-2"
              options={THEME_CARDS}
              value={theme}
              onValueChange={(value) => changeLook({ theme: value })}
            />
          )}
        </SettingRow>
      </Row>
      <Row>
        <TextSizeRow />
      </Row>
      <Row>
        <ButtonSizeRow caption="Accessible names every tool and sets them apart. Largest is for eye gaze, a head pointer or a switch." />
      </Row>
      <Row>
        <FontRow caption="Atkinson Hyperlegible is made for low vision, and OpenDyslexic for dyslexia." />
      </Row>
      <Row>
        <Choice<MotionSetting>
          name="Motion"
          caption="Auto matches your device. Reduced stops everything that slides, fades or zooms."
          options={MOTIONS}
          value={motion}
          onChange={(value) => update({ motion: value })}
        />
      </Row>
      <SwitchRow
        label="Color-coded terms"
        description="Like terms share a color and a kind of line, and each side of an equation has its own tint."
        checked={colorTerms}
        onCheckedChange={(on) => update({ colorTerms: on })}
      />
    </Group>
  );
}
