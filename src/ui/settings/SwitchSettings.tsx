import { useEffect, useId, useState } from "react";
import { announce } from "../../a11y/announcer";
import { DWELL_TIMES } from "../../access/dwell";
import { holdScanKeys } from "../../access/scanState";
import { keyName } from "../../access/scanning";
import { useSettings } from "../../settings/settings";
import { Button } from "../base";
import { KEY } from "../base/styles";
import { Choice, SettingRow } from "../shell/settingRows";
import { Group, Row, SwitchRow } from "./parts";

const INTERVALS = [
  { value: 1000, label: "1 s", name: "1 second" },
  { value: 1500, label: "1.5 s", name: "1.5 seconds" },
  { value: 2000, label: "2 s", name: "2 seconds" },
  { value: 3000, label: "3 s", name: "3 seconds" },
  { value: 5000, label: "5 s", name: "5 seconds" },
] as const;

const MODES = [
  { value: "off", label: "Off" },
  { value: "one", label: "One switch" },
  { value: "two", label: "Two switches" },
] as const;

const MODE_WORDS = {
  off: "A ring moves over the screen and a switch chooses what it is on, for someone who works the device with one or two switches. A switch is any button that sends a key, like Space or Enter.",
  one: "The ring moves by itself, and the switch chooses what it is on. Exit scanning is the last thing it goes over; the switch starts it again.",
  two: "One switch moves the ring on, and the other chooses what it is on. Exit scanning is the last thing it goes over; the key that chooses starts it again.",
} as const;

const TYPING_KEYS = [
  { value: "scan", label: "Keep scanning" },
  { value: "type", label: "Type" },
] as const;

const TYPING_WORDS = {
  scan: "In a text or math box the ring goes over Done typing and Keyboard, and over the on-screen keyboard once it is open, so one switch is enough.",
  type: "In a text or math box the switch keys type as usual. Hold Alt with a switch's key to reach Done typing and Keyboard.",
} as const;

const REPEAT_GUARDS = [
  { value: 0, label: "Off" },
  { value: 500, label: "0.5 s", name: "0.5 seconds" },
  { value: 1000, label: "1 s", name: "1 second" },
  { value: 2000, label: "2 s", name: "2 seconds" },
] as const;

/**
 * A key to choose: press Change, then the key. It can't be the other key, and Escape leaves it as it was. While it
 * listens, scanning lets every key through.
 */
function KeyChoice({
  label,
  value,
  other,
  onChange,
}: {
  label: string;
  value: string;
  other: string;
  onChange(key: string): void;
}) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const keyId = useId();
  useEffect(() => {
    if (!listening) return;
    const release = holdScanKeys();
    const onKey = (e: KeyboardEvent) => {
      if (["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setListening(false);
        return;
      }
      if (e.key === other) {
        setProblem(`${keyName(e.key)} is the other switch's key. Press a different key.`);
        return;
      }
      onChange(e.key);
      setListening(false);
      announce(`${label} is now ${keyName(e.key)}`);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      release();
    };
  }, [listening, other, onChange, label]);
  return (
    <SettingRow
      name={label}
      caption={
        problem ? (
          <span role="alert" className="font-semibold text-danger">
            {problem}
          </span>
        ) : undefined
      }
    >
      {() => (
        <span className="flex flex-wrap items-center gap-3">
          <kbd
            id={keyId}
            className={`${KEY} min-w-20 py-1.5 text-center font-semibold ${listening ? "text-accent" : ""}`}
          >
            {listening ? "Press a key" : keyName(value)}
          </kbd>
          <Button
            aria-label={listening ? `Cancel changing ${label}` : `Change ${label}`}
            aria-describedby={keyId}
            onClick={() => {
              setProblem("");
              setListening((on) => !on);
            }}
          >
            {listening ? "Cancel" : "Change"}
          </Button>
        </span>
      )}
    </SettingRow>
  );
}

/**
 * Settings → Switches and dwell: pressing without a mouse or a finger. Switch scanning (roadmap 2.2) with its speed and
 * keys, dwell (2.3), and the guard against a press that comes twice (2.5). What belongs to scanning or dwell is there
 * only while it is on.
 */
export function SwitchSettings() {
  const settings = useSettings();
  const { scanning, scanKeyNext, scanKeySelect, typingKeys, dwell, update } = settings;
  return (
    <Group>
      <Row>
        <Choice
          name="Switch scanning"
          caption={MODE_WORDS[scanning]}
          options={MODES}
          value={scanning}
          onChange={(value) => update({ scanning: value })}
        />
      </Row>
      {scanning === "one" ? (
        <Row key="speed" arrives>
          <Choice
            name="Time on each item"
            options={INTERVALS}
            value={settings.scanIntervalMs}
            onChange={(scanIntervalMs) => update({ scanIntervalMs })}
          />
        </Row>
      ) : null}
      {scanning === "two" ? (
        <Row key="next" arrives>
          <KeyChoice
            label="Key that moves on"
            value={scanKeyNext}
            other={scanKeySelect}
            onChange={(key) => update({ scanKeyNext: key })}
          />
        </Row>
      ) : null}
      {scanning !== "off" ? (
        <Row key="select" arrives>
          <KeyChoice
            label="Key that chooses"
            value={scanKeySelect}
            other={scanKeyNext}
            onChange={(key) => update({ scanKeySelect: key })}
          />
        </Row>
      ) : null}
      {scanning !== "off" ? (
        <Row key="typing" arrives>
          <Choice
            name="Switch keys while typing"
            caption={TYPING_WORDS[typingKeys]}
            options={TYPING_KEYS}
            value={typingKeys}
            onChange={(value) => update({ typingKeys: value })}
          />
        </Row>
      ) : null}
      <SwitchRow
        label="Dwell to click"
        description="Rest the pointer on a button, a menu item or an object to press it. For eye gaze, a head pointer or a mouse that can't click. Dwell never draws."
        checked={dwell}
        onCheckedChange={(on) => update({ dwell: on })}
      />
      {dwell ? (
        <Row key="time" arrives>
          <Choice
            name="How long to rest"
            caption="A ring fills while it waits. Move away to cancel."
            options={DWELL_TIMES}
            value={settings.dwellMs}
            onChange={(dwellMs) => update({ dwellMs })}
          />
        </Row>
      ) : null}
      <Row>
        <Choice
          name="Ignore a repeated press"
          caption="For a tremor or a switch that bounces: a second press on the same button within this time does nothing."
          options={REPEAT_GUARDS}
          value={settings.repeatGuardMs}
          onChange={(repeatGuardMs) => update({ repeatGuardMs })}
        />
      </Row>
    </Group>
  );
}
