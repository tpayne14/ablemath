import { Volume2 } from "lucide-react";
import { chooseVoice, isOnlineVoice, speak, speechSupported, useVoices, voiceProvider } from "../../audio/speech";
import { BRAILLE_GRADES, useSettings } from "../../settings/settings";
import { Button } from "../base";
import { Choice, SettingRow } from "../shell/settingRows";
import { Group, Note, Row, SelectRow, SwitchRow } from "./parts";

/** Settings → Reading aloud: the voice and its speed, the words lit as they are read, and braille for words. */
export function ReadingSettings() {
  const settings = useSettings();
  const voices = useVoices();
  const automatic = chooseVoice(voices, "");
  const current = chooseVoice(voices, settings.voiceURI);
  const online = voices.filter(isOnlineVoice);
  const onDevice = voices.filter((v) => !isOnlineVoice(v));
  const voiceName = (v: SpeechSynthesisVoice) => `${v.name} (${v.lang})`;
  const supported = speechSupported();
  return (
    <>
      <Group>
        {supported ? (
          <>
            <SelectRow
              name="Voice"
              value={settings.voiceURI}
              onChange={(voiceURI) => settings.update({ voiceURI })}
              caption={
                current && isOnlineVoice(current)
                  ? `${current.name} is an online voice: the words being read are sent to ${voiceProvider(current)} to turn them into speech. Without the internet, a voice on this device reads instead.`
                  : current
                    ? "This voice works on this device: nothing is sent anywhere."
                    : "This browser has no voice on this device, so reading aloud won't read unless you choose an online voice."
              }
              after={
                <Button
                  icon={<Volume2 size={20} />}
                  onClick={() =>
                    speak("This is how reading aloud sounds.", {
                      rate: settings.speechRate,
                      voiceURI: settings.voiceURI,
                    })
                  }
                >
                  Try it
                </Button>
              }
            >
              <option value="">
                {automatic
                  ? `Most natural on this device: ${automatic.name}`
                  : voices.length
                    ? "No voice on this device"
                    : "Most natural voice on this device"}
              </option>
              {online.length ? (
                <optgroup label="Online voices: the words are sent away">
                  {online.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {voiceName(v)}, online: sends the words to {voiceProvider(v)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {onDevice.length ? (
                <optgroup label="Voices on this device">
                  {onDevice.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {voiceName(v)}, on this device
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </SelectRow>
            <Row>
              <SettingRow name="Speed">
                {(labelId) => (
                  <span className="flex min-w-0 flex-[0_1_18rem] items-center gap-3 max-md:basis-full">
                    <input
                      type="range"
                      aria-labelledby={labelId}
                      min={0.5}
                      max={2}
                      step={0.25}
                      value={settings.speechRate}
                      aria-valuetext={`${settings.speechRate} times normal speed`}
                      onChange={(e) => settings.update({ speechRate: Number(e.target.value) })}
                      className="mc-range flex-1"
                    />
                    <span aria-hidden="true" className="w-12 text-end font-medium tabular-nums">
                      {settings.speechRate}×
                    </span>
                  </span>
                )}
              </SettingRow>
            </Row>
            <SwitchRow
              label="Highlight each word as it's read"
              checked={settings.highlightWords}
              onCheckedChange={(highlightWords) => settings.update({ highlightWords })}
            />
          </>
        ) : (
          <Row>
            <p className="m-0 font-semibold">This browser can't read aloud. Chrome, Edge and Safari can.</p>
          </Row>
        )}
        <Row>
          <Choice
            name="Braille for words"
            caption="For the braille shown in Details. Math is always written in Nemeth."
            options={BRAILLE_GRADES}
            value={settings.brailleWords}
            onChange={(brailleWords) => settings.update({ brailleWords })}
          />
        </Row>
      </Group>
      {supported ? (
        <Note>
          Nothing plays until you press a Read button. Some voices don't say which word they are on; for those the
          highlight follows an estimate.
        </Note>
      ) : null}
    </>
  );
}
