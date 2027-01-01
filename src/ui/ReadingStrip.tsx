import { ChevronLeft, ChevronRight, RotateCcw, Square, Volume2, VolumeX, X } from "lucide-react";
import { endParts, nextPart, previousPart, repeatPart, usePartReading } from "../audio/parts";
import { isOnlineVoice, stopSpeaking, useReading, useVoices } from "../audio/speech";
import { useSettings } from "../settings/settings";
import { Button } from "./base";
import { openVoicePicker } from "./voicePicker";

const ISLAND =
  "pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-(--mc-radius-lg) border border-solid border-line bg-raised py-1 ps-3.5 pe-1 shadow-(--mc-shadow)";

/**
 * Said in words when there was no voice to read with, so an online one is never used unasked: what happened, and the
 * way to the voice picker when there is an online voice to choose.
 */
export function VoiceNotice() {
  const problem = useReading((s) => s.problem);
  const online = useVoices().some(isOnlineVoice);
  if (!problem) return null;
  return (
    <section
      aria-label="Reading aloud"
      data-testid="voice-notice"
      data-scan-region="reading"
      data-anim="drop"
      className={`${ISLAND} w-fit flex-wrap`}
    >
      <VolumeX size={20} aria-hidden="true" className="shrink-0 text-accent" />
      <p role="alert" className="m-0 min-w-0 flex-1 basis-48 px-1">
        {problem === "unreachable"
          ? "Nothing was read: the online voice you chose can't be reached, and this browser has no voice on this device."
          : online
            ? "Nothing was read: this browser has no voice on this device. An online voice sends the words to another company, so it is only used if you choose one."
            : "Nothing was read: this browser has no voice on this device."}
      </p>
      {online && problem === "noDeviceVoice" ? <Button onClick={openVoicePicker}>Choose a voice</Button> : null}
      <Button variant="quiet" iconOnly icon={<X size={20} />} aria-label="Close this message" onClick={endParts} />
    </section>
  );
}

/**
 * Shows what is being read aloud, with the current word highlighted (bold,
 * underlined and on a yellow background, so not by color alone). Not a live
 * region: the speech itself is the audio, a screen reader shouldn't repeat it.
 */
export function ReadingStrip() {
  const reading = useReading();
  const { parts, index, active } = usePartReading();
  const highlight = useSettings((s) => s.highlightWords);
  const { speaking, wordStart, wordEnd, problem } = reading;
  // Reading in parts stays up between parts, showing the part just said, so the student can go on when ready.
  const text = speaking ? reading.text : active ? (parts[index] ?? "") : "";
  if (problem) return <VoiceNotice />;
  if ((!speaking && !active) || !text) return null;
  const hasWord = highlight && wordEnd > wordStart;
  return (
    <section
      aria-label="Reading aloud"
      data-testid="reading-strip"
      data-scan-region="reading"
      // The canvas's Voice and reading aloud: one island under the top corners, what's read in words, and Stop.
      data-anim="drop"
      className={`${ISLAND} max-h-32 w-fit overflow-y-auto`}
    >
      <Volume2 size={20} aria-hidden="true" className="shrink-0 text-accent" />
      <p className="m-0 min-w-0 flex-1 px-1 whitespace-pre-line">
        {hasWord ? (
          <>
            {text.slice(0, wordStart)}
            <mark className="rounded bg-[#ffe066] px-0.5 font-bold text-black underline decoration-2 underline-offset-4">
              {text.slice(wordStart, wordEnd)}
            </mark>
            {text.slice(wordEnd)}
          </>
        ) : (
          text
        )}
      </p>
      <span aria-hidden="true" className="w-px shrink-0 self-stretch bg-line" />
      {active ? (
        <>
          <span className="shrink-0 font-semibold" data-testid="part-count">
            Part {index + 1} of {parts.length}
          </span>
          <Button
            variant="quiet"
            iconOnly
            icon={<ChevronLeft size={20} />}
            aria-label="Previous part"
            disabled={index === 0}
            onClick={previousPart}
          />
          <Button
            variant="quiet"
            iconOnly
            icon={<RotateCcw size={20} />}
            aria-label="Say this part again"
            onClick={repeatPart}
          />
          <Button
            variant="quiet"
            iconOnly
            icon={<ChevronRight size={20} />}
            aria-label="Next part"
            disabled={index >= parts.length - 1}
            onClick={nextPart}
          />
        </>
      ) : null}
      <Button
        variant="quiet"
        iconOnly
        icon={<Square size={20} />}
        aria-label="Stop reading"
        onClick={active ? endParts : stopSpeaking}
      />
    </section>
  );
}
