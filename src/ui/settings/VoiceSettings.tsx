import { Mic } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { announce } from "../../a11y/announcer";
import { useSettings } from "../../settings/settings";
import {
  listMicrophones,
  microphoneProblem,
  microphoneSupported,
  openMicrophone,
  QUIET_LEVEL,
  type Microphone,
  type MicrophoneChoice,
  type MicSensitivity,
} from "../../voice/microphone";
import { speechInputSupported } from "../../voice/recognition";
import { useVoice } from "../../voice/voice";
import { Button } from "../base";
import { MicMeter } from "../MicMeter";
import { Choice, SettingRow } from "../shell/settingRows";
import { Group, Note, Row, SelectRow, SwitchRow } from "./parts";

/** Settings → Voice input: what talking does, which microphone hears it, and where the words go. */
export function VoiceSettings({ open }: { open: boolean }) {
  const settings = useSettings();
  return (
    <>
      <Group>
        <SwitchRow
          label="Voice commands"
          description="Say “add equation”, “plot y equals x squared” or “undo” (“what can I say” lists them). Off, everything you say is typed."
          checked={settings.voiceCommands}
          onCheckedChange={(voiceCommands) => settings.update({ voiceCommands })}
        />
        <SwitchRow
          label="Hold Shift + Space to talk"
          description="Talk without reaching for the mic, even while typing. Turn off if you use speech recognition software."
          checked={settings.voiceShortcut}
          onCheckedChange={(voiceShortcut) => settings.update({ voiceShortcut })}
        />
        <SwitchRow
          label="Tap to start and stop the mic"
          description="Press the mic (or Shift + Space) once to listen and again to stop, instead of holding it."
          checked={settings.voiceTap}
          onCheckedChange={(voiceTap) => settings.update({ voiceTap })}
        />
        <MicrophoneRows open={open} />
      </Group>
      <Note>
        Your browser turns what you say into words: Chrome and Edge send it to Google or Microsoft, and Safari may send
        it to Apple. The mic is on only while voice input is listening or you are testing it, and nothing is sent during
        a test.
      </Note>
    </>
  );
}

const SENSITIVITIES: readonly { value: MicSensitivity; label: string; hint: string }[] = [
  { value: "normal", label: "Normal", hint: "For a headset, or if other voices in the room come through." },
  { value: "high", label: "High", hint: "For speaking close to the computer." },
  { value: "highest", label: "Highest", hint: "Hears a quiet voice from your seat at a laptop." },
];

/** The microphones on this device, listed again when one is plugged in or their names become available. */
function useMicrophones(): [MicrophoneChoice[], () => void] {
  const [microphones, setMicrophones] = useState<MicrophoneChoice[]>([]);
  const refresh = useCallback(() => {
    listMicrophones().then(setMicrophones, () => setMicrophones([]));
  }, []);
  useEffect(() => {
    if (!microphoneSupported()) return;
    refresh();
    const devices = navigator.mediaDevices;
    devices.addEventListener("devicechange", refresh);
    return () => devices.removeEventListener("devicechange", refresh);
  }, [refresh]);
  return [microphones, refresh];
}

function MicrophoneRows({ open }: { open: boolean }) {
  const settings = useSettings();
  const tuned = useVoice((s) => s.tunedMic);
  const [microphones, refresh] = useMicrophones();
  if (!speechInputSupported() || !microphoneSupported()) return null;
  if (tuned === false) {
    return (
      <div data-testid="mic-untuned" className="py-3">
        <Note>
          This browser's speech recognition listens to the microphone itself, so AbleMath can't turn it up. If you have
          to get close for it to hear you, turn the microphone up in your device's sound settings.
        </Note>
      </div>
    );
  }
  const missing =
    settings.micDeviceId !== "" && microphones.length > 0 && !microphones.some((m) => m.id === settings.micDeviceId);
  return (
    <>
      <SelectRow
        name="Microphone"
        value={settings.micDeviceId}
        onChange={(micDeviceId) => settings.update({ micDeviceId })}
        caption={
          microphones.length
            ? undefined
            : "Your microphones are listed here once AbleMath is allowed to use one: hold the mic, or test it below."
        }
      >
        <option value="">The browser's default microphone</option>
        {microphones.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
        {missing ? (
          <option value={settings.micDeviceId}>A microphone that isn't plugged in (using the default)</option>
        ) : null}
      </SelectRow>
      <Row>
        <Choice<MicSensitivity>
          name="Mic sensitivity"
          value={settings.micSensitivity}
          onChange={(micSensitivity) => settings.update({ micSensitivity })}
          options={SENSITIVITIES.map(({ value, label }) => ({ value, label }))}
          caption={SENSITIVITIES.find((o) => o.value === settings.micSensitivity)?.hint}
        />
      </Row>
      <Row>
        <MicTest open={open} onOpened={refresh} />
      </Row>
    </>
  );
}

type Verdict = "silent" | "quiet" | "loud";

/** What to try when the test can't hear the student well: sensitivity first, until it's as high as it goes. */
function quietTip(sensitivity: MicSensitivity): string {
  return sensitivity === "highest"
    ? "move closer, choose another microphone, or turn it up in your device's sound settings."
    : "move closer, or turn Mic sensitivity up.";
}

function verdictText(verdict: Verdict, sensitivity: MicSensitivity): string {
  if (verdict === "silent") return "Say something to see how loud you come through.";
  return verdict === "quiet" ? `Too quiet: ${quietTip(sensitivity)}` : "Loud enough.";
}

/** Below this, the test is waiting for the student to speak. */
const SILENT_LEVEL = 0.15;

/** Opens the microphone as voice input would, and shows how loud the student comes through. */
function MicTest({ open, onOpened }: { open: boolean; onOpened(): void }) {
  const deviceId = useSettings((s) => s.micDeviceId);
  const sensitivity = useSettings((s) => s.micSensitivity);
  const [testing, setTesting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict>("silent");
  const mic = useRef<Microphone | null>(null);
  const active = testing && open;

  // Closing Settings ends the test.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setTesting(false);
  }

  // Opened again when the microphone or sensitivity changes, so the test hears what voice input would.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let opened: Microphone | null = null;
    openMicrophone({ deviceId, sensitivity }).then(
      (m) => {
        if (cancelled) return m.close();
        opened = m;
        mic.current = m;
        // Allowed now, so the microphones have names.
        onOpened();
      },
      (error: unknown) => {
        if (cancelled) return;
        setProblem(microphoneProblem(error));
        setTesting(false);
      },
    );
    let recent = 0;
    const timer = window.setInterval(() => {
      recent = Math.max(mic.current?.level() ?? 0, recent * 0.8);
      setVerdict(recent < SILENT_LEVEL ? "silent" : recent < QUIET_LEVEL ? "quiet" : "loud");
    }, 250);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      opened?.close();
      mic.current = null;
      setVerdict("silent");
    };
  }, [active, deviceId, sensitivity, onOpened]);

  const stop = () => {
    const loudest = mic.current?.loudest() ?? 0;
    setTesting(false);
    announce(
      loudest >= QUIET_LEVEL
        ? "Test stopped. You came through loud enough."
        : `Test stopped. You came through too quietly. To fix it, ${quietTip(sensitivity)}`,
    );
  };

  return (
    <SettingRow
      name="How loud you come through"
      caption={
        problem ? (
          <span role="alert" className="font-semibold text-danger">
            {problem}
          </span>
        ) : active ? (
          <span data-testid="mic-test-verdict">{verdictText(verdict, sensitivity)}</span>
        ) : undefined
      }
    >
      {() => (
        <span className="flex flex-wrap items-center gap-3">
          {active ? (
            <span data-anim="fade" className="inline-flex">
              <MicMeter level={() => mic.current?.level() ?? 0} />
            </span>
          ) : null}
          <Button
            icon={<Mic size={20} />}
            data-testid="mic-test"
            onClick={() => {
              if (testing) return stop();
              setProblem(null);
              setTesting(true);
            }}
          >
            {testing ? "Stop the test" : "Test the microphone"}
          </Button>
        </span>
      )}
    </SettingRow>
  );
}
