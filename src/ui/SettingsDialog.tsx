import type { KeyboardEvent, ReactNode } from "react";
import {
  Accessibility,
  ArrowLeft,
  ChevronRight,
  CircleUserRound,
  Info,
  Keyboard,
  ListChecks,
  Mic,
  Palette,
  PenLine,
  ShieldCheck,
  Spline,
  Undo2,
  Volume2,
} from "lucide-react";
import { Fragment, useId, useRef, useState } from "react";
import { announce } from "../a11y/announcer";
import { useMediaQuery, useSettings } from "../settings/settings";
import { Button, CloseButton, Dialog } from "./base";
import { FOCUS_RING, ICON } from "./base/styles";
import { Thumb } from "./base/Thumb";
import { AboutSettings, PrivacySettings } from "./settings/AboutSettings";
import { DrawingSettings, GraphSettings, KeyboardSettings, SolvingSettings } from "./settings/BoardSettings";
import { LookSettings } from "./settings/LookSettings";
import { ProfilesSettings } from "./settings/ProfilesSettings";
import { ReadingSettings } from "./settings/ReadingSettings";
import { SwitchSettings } from "./settings/SwitchSettings";
import { VoiceSettings } from "./settings/VoiceSettings";

/** The sections, in four groups: how it looks and sounds, how it is worked, what the tools do, and the app itself. */
const GROUPS = [
  [
    { id: "look", label: "Look and text", icon: <Palette /> },
    { id: "profiles", label: "Profiles", icon: <CircleUserRound /> },
    { id: "reading", label: "Reading aloud", icon: <Volume2 /> },
  ],
  [
    { id: "voice", label: "Voice input", icon: <Mic /> },
    { id: "keys", label: "Keyboard", icon: <Keyboard /> },
    { id: "switches", label: "Switches and dwell", icon: <Accessibility /> },
  ],
  [
    { id: "drawing", label: "Board and drawing", icon: <PenLine /> },
    { id: "graphs", label: "Graphs and geometry", icon: <Spline /> },
    { id: "solving", label: "Step by step", icon: <ListChecks /> },
  ],
  [
    { id: "privacy", label: "Privacy", icon: <ShieldCheck /> },
    { id: "about", label: "About", icon: <Info /> },
  ],
] as const;
const SECTIONS = GROUPS.flat();
type SectionId = (typeof SECTIONS)[number]["id"];
const LAST_SECTION = "ablemath-settings-section";

/** The section last used in this visit (sessionStorage), else the first. */
function lastSection(): SectionId {
  try {
    const saved = sessionStorage.getItem(LAST_SECTION);
    if (SECTIONS.some((s) => s.id === saved)) return saved as SectionId;
  } catch {
    /* storage can be unavailable */
  }
  return "look";
}

/**
 * Settings, in Direction C (docs/dialogs-plan.md, Step 1; the design canvas's Settings): the sections down the
 * left, one at a time on the right, no Save button (every change applies at once). Up and Down move between
 * the sections, Enter opens one, Tab goes into it. On a phone the list is the first screen and a section opens
 * over it, with Back. Every setting is one row: its name at the start, its control at the end (settings/parts.tsx).
 */
export function SettingsDialog({
  open,
  onClose,
  onShortcuts,
  openAt,
}: {
  open: boolean;
  /** A section to open at, in place of the one last used. */
  openAt?: SectionId;
  onClose(): void;
  /** "See all shortcuts" in Keyboard: the app closes Settings and opens the shortcuts dialog. */
  onShortcuts?(): void;
}) {
  const phone = useMediaQuery("(width < 48rem)");
  const marker = useId();
  const [section, setSection] = useState<SectionId>(lastSection);
  // On a phone: whether a section is open over the list, and whether the list has been come back to.
  const [sectionOpen, setSectionOpen] = useState(false);
  const [back, setBack] = useState(false);
  /** Every setting as it was before Reset, so it can be undone: until Settings is closed. */
  const [before, setBefore] = useState<ReturnType<typeof useSettings.getState> | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setBack(false);
    setBefore(null);
    if (!open) setSectionOpen(false);
    else if (openAt) {
      setSection(openAt);
      setSectionOpen(true);
    }
  }
  const items = useRef(new Map<SectionId, HTMLButtonElement>());
  const current = SECTIONS.find((s) => s.id === section)!;
  const choose = (id: SectionId) => {
    setSection(id);
    setSectionOpen(true);
    try {
      sessionStorage.setItem(LAST_SECTION, id);
    } catch {
      /* storage can be unavailable */
    }
  };
  const onNavKey = (e: KeyboardEvent, id: SectionId) => {
    const index = SECTIONS.findIndex((s) => s.id === id);
    const last = SECTIONS.length - 1;
    const to =
      e.key === "ArrowDown"
        ? (index + 1) % SECTIONS.length
        : e.key === "ArrowUp"
          ? (index + last) % SECTIONS.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : -1;
    if (to < 0) return;
    e.preventDefault();
    items.current.get(SECTIONS[to]!.id)?.focus();
  };
  const reset = () => {
    const was = useSettings.getState();
    was.reset();
    setBefore(was);
    announce("All settings are back to their defaults. Undo is beside Reset");
  };
  const undoReset = () => {
    if (before) useSettings.setState(before);
    setBefore(null);
    announce("Your settings are back as they were");
  };

  const navItem = ({ id, label, icon }: (typeof SECTIONS)[number]) => {
    const here = id === section && !phone;
    return (
      <button
        key={id}
        ref={(el) => {
          if (el) items.current.set(id, el);
          else items.current.delete(id);
        }}
        type="button"
        tabIndex={id === section ? 0 : -1}
        aria-current={id === section ? "page" : undefined}
        onClick={() => choose(id)}
        onKeyDown={(e) => onNavKey(e, id)}
        className={`relative isolate flex min-h-(--mc-size-target) w-full shrink-0 items-center gap-3 rounded-(--mc-radius) border-0 bg-transparent px-3 text-start font-sans text-(length:--mc-text-base) text-fg ${FOCUS_RING} ${
          here ? "font-semibold" : "hover:bg-surface-2"
        }`}
      >
        {here ? (
          <Thumb
            group={marker}
            className="inset-0 rounded-(--mc-radius) bg-selected before:absolute before:inset-y-2 before:start-0 before:w-[3px] before:rounded-full before:bg-accent"
          />
        ) : null}
        <span aria-hidden="true" className={`${ICON} ${here || phone ? "text-accent" : "text-muted"}`}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">{label}</span>
        {phone ? <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100" /> : null}
      </button>
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title="Settings" size="lg" bare closeOnBackdrop>
      {({ titleId, close }) => {
        const showList = !phone || !sectionOpen;
        const showSection = !phone || sectionOpen;
        const closeButton = <CloseButton aria-label="Close settings" onClick={close} />;
        // Always in sight on a laptop; at the end of the section on a phone, which needs the room.
        const foot = (
          <div className="flex flex-wrap items-center justify-between gap-2 border-0 border-t border-solid border-line py-2.5 text-(length:--mc-text-sm) text-muted md:bg-surface md:px-7">
            <span className="min-w-0 flex-1 basis-40 leading-snug">
              {before
                ? "All settings are back to their defaults. Your profiles are kept."
                : "Changes apply straight away and are saved on this device."}
            </span>
            <span className="flex flex-wrap items-center gap-(--mc-size-gap)">
              {before ? (
                <Button data-anim="pop" icon={<Undo2 size={20} />} aria-label="Undo the reset" onClick={undoReset}>
                  Undo
                </Button>
              ) : null}
              <Button variant="quiet" onClick={reset}>
                Reset all settings
              </Button>
            </span>
          </div>
        );
        return (
          <div className="grid min-h-0 flex-1 md:grid-cols-[auto_minmax(0,1fr)]">
            {showList ? (
              <nav
                aria-label="Settings sections"
                className={`flex min-h-0 flex-col gap-0.5 overflow-y-auto border-0 border-e border-solid border-line bg-surface p-2.5 md:w-64 max-md:px-4 ${phone && back ? "mc-arrive-start" : ""}`}
              >
                <div className="mt-1.5 mb-1.5 flex min-h-(--mc-size-target) shrink-0 items-center justify-between ps-3">
                  <h2 id={titleId} className="m-0 text-(length:--mc-text-lg) leading-tight font-bold">
                    Settings
                  </h2>
                  {phone ? closeButton : null}
                </div>
                {GROUPS.map((group, i) => (
                  <Fragment key={group[0].id}>
                    {i ? <hr className="mx-3 my-1.5 border-0 border-t border-solid border-line" /> : null}
                    {group.map(navItem)}
                  </Fragment>
                ))}
              </nav>
            ) : null}
            {showSection ? (
              <div className={`flex min-h-0 min-w-0 flex-col overflow-y-auto ${phone ? "mc-arrive-end" : ""}`}>
                {/* On a phone the list (with the visible title) is behind the section: keep the dialog named. */}
                {showList ? null : (
                  <h2 id={titleId} className="sr-only">
                    Settings
                  </h2>
                )}
                <header className="@container ps-7 pe-4 pt-4 pb-1 max-md:ps-3">
                  {/* On a phone with large text the title goes under Back and Close. */}
                  <div className="flex flex-wrap items-center justify-between gap-[max(0.5rem,var(--mc-size-gap))]">
                    {phone ? (
                      <Button
                        icon={<ArrowLeft size={20} />}
                        onClick={() => {
                          setBack(true);
                          setSectionOpen(false);
                        }}
                      >
                        Back
                      </Button>
                    ) : null}
                    <h3
                      className={`m-0 min-w-0 flex-1 text-(length:--mc-text-lg) font-bold ${phone ? "@max-[18rem]:order-last @max-[18rem]:basis-full" : ""}`}
                    >
                      {current.label}
                    </h3>
                    {closeButton}
                  </div>
                </header>
                {/* Each section starts at its top and comes in softly. */}
                <div key={section} className="min-h-40 flex-1 overflow-y-auto px-7 pt-1 pb-6 max-md:px-4">
                  <div className={`flex flex-col gap-5 ${phone ? "" : "mc-arrive"}`}>
                    <SectionBody id={section} open={open} onShortcuts={onShortcuts} />
                    {phone ? foot : null}
                  </div>
                </div>
                {phone ? null : foot}
              </div>
            ) : null}
          </div>
        );
      }}
    </Dialog>
  );
}

function SectionBody({ id, open, onShortcuts }: { id: SectionId; open: boolean; onShortcuts?(): void }): ReactNode {
  switch (id) {
    case "look":
      return <LookSettings />;
    case "profiles":
      return <ProfilesSettings />;
    case "reading":
      return <ReadingSettings />;
    case "voice":
      return <VoiceSettings open={open} />;
    case "keys":
      return <KeyboardSettings onShortcuts={onShortcuts} />;
    case "switches":
      return <SwitchSettings />;
    case "drawing":
      return <DrawingSettings />;
    case "graphs":
      return <GraphSettings />;
    case "solving":
      return <SolvingSettings />;
    case "privacy":
      return <PrivacySettings />;
    case "about":
      return <AboutSettings />;
  }
}
