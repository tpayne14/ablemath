import { Check, Pencil, Plus, RotateCcw, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { announce } from "../../a11y/announcer";
import { MAX_PROFILE_NAME, readyMadeProfiles, type Profile } from "../../settings/profiles";
import { profileWords } from "../../settings/profileWords";
import { DEFAULT_SETTINGS, useSettings } from "../../settings/settings";
import { Button, Field } from "../base";
import { FIELD } from "../base/styles";
import { Group, Note, Row } from "./parts";

/**
 * Settings → Profiles (roadmap 2.1): a person's whole setup under one name. Each says what it changes, so nobody has to
 * try one to find out; a new one is made from the settings as they are. Deleting can be undone. They stay on this device.
 */
export function ProfilesSettings() {
  const profiles = useSettings((s) => s.profiles);
  const activeProfile = useSettings((s) => s.activeProfile);
  const { makeProfile, switchProfile, renameProfile, deleteProfile, restoreReadyMadeProfiles } = useSettings.getState();
  const [name, setName] = useState("");
  /** The one just deleted, and every setting as it was, until something else is done here. */
  const [deleted, setDeleted] = useState<{ name: string; before: ReturnType<typeof useSettings.getState> } | null>(
    null,
  );
  const nameId = useId();
  const missingReadyMade = readyMadeProfiles(DEFAULT_SETTINGS).some((r) => !profiles.some((p) => p.id === r.id));

  const make = () => {
    setDeleted(null);
    const id = makeProfile(name.trim() || "My profile");
    const made = useSettings.getState().profiles.find((p) => p.id === id);
    setName("");
    announce(`Profile ${made?.name ?? ""} made and in use`);
  };

  return (
    <>
      <p className="m-0">
        A profile keeps everything a student needs under one name. While one is in use, changing a setting changes the
        profile too.
      </p>
      <Group>
        <ul aria-label="Profiles" className="mc-rows m-0 list-none p-0">
          {profiles.map((p) => (
            <ProfileRow
              key={p.id}
              profile={p}
              active={p.id === activeProfile}
              onUse={() => {
                setDeleted(null);
                switchProfile(p.id);
                announce(`${p.name} profile in use`);
              }}
              onStop={() => {
                setDeleted(null);
                switchProfile("");
                announce("No profile in use. Your settings from before are back");
              }}
              onRename={(next) => {
                renameProfile(p.id, next);
                announce(`Profile renamed to ${useSettings.getState().profiles.find((q) => q.id === p.id)?.name}`);
              }}
              onDelete={() => {
                setDeleted({ name: p.name, before: useSettings.getState() });
                deleteProfile(p.id);
                announce(`Profile ${p.name} deleted. Undo is under the list`);
              }}
            />
          ))}
        </ul>
        {profiles.length === 0 ? (
          <Row>
            <p className="m-0 text-muted">No profiles yet.</p>
          </Row>
        ) : null}
        {deleted ? (
          <Row key={deleted.name} arrives>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 flex-1 text-muted">{deleted.name} deleted.</span>
              <Button
                icon={<Undo2 size={20} />}
                aria-label={`Undo deleting ${deleted.name}`}
                onClick={() => {
                  useSettings.setState(deleted.before);
                  setDeleted(null);
                  announce(`Profile ${deleted.name} is back`);
                }}
              >
                Undo
              </Button>
            </div>
          </Row>
        ) : null}
        <Row>
          <form
            className="flex flex-wrap items-center gap-x-3 gap-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              make();
            }}
          >
            <label htmlFor={nameId} className="sr-only">
              Name for a new profile
            </label>
            <input
              id={nameId}
              value={name}
              maxLength={MAX_PROFILE_NAME}
              placeholder="Name a new profile"
              onChange={(e) => setName(e.target.value)}
              className={`min-h-(--mc-size-target) min-w-48 flex-1 px-3 ${FIELD}`}
            />
            <Button type="submit" icon={<Plus size={20} />} aria-label="Make profile from current settings">
              Make profile
            </Button>
          </form>
          <p className="m-0 mt-1.5 text-(length:--mc-text-sm) leading-snug text-muted">
            It is made from the settings you have now.
          </p>
        </Row>
      </Group>
      {missingReadyMade ? (
        <div data-anim="collapse">
          <Button
            icon={<RotateCcw size={20} />}
            onClick={() => {
              setDeleted(null);
              restoreReadyMadeProfiles();
            }}
          >
            Bring back the ready-made profiles
          </Button>
        </div>
      ) : null}
      <Note>Profiles are saved on this device only. They are not sent anywhere.</Note>
    </>
  );
}

function ProfileRow({
  profile,
  active,
  onUse,
  onStop,
  onRename,
  onDelete,
}: {
  profile: Profile;
  active: boolean;
  onUse(): void;
  onStop(): void;
  onRename(name: string): void;
  onDelete(): void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(profile.name);
  const nameField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (renaming) nameField.current?.select();
  }, [renaming]);
  const finish = (save: boolean) => {
    if (save) onRename(draft);
    setRenaming(false);
  };
  return (
    <li
      aria-label={profile.name}
      data-anim="collapse"
      className={`py-2.5 ${
        // The one in use has a marker at its start, as the chosen row of any list has.
        active
          ? "relative before:absolute before:inset-y-2.5 before:-start-3 before:w-[3px] before:rounded-full before:bg-accent"
          : ""
      }`}
    >
      {renaming ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            finish(true);
          }}
        >
          <Field
            label={`New name for ${profile.name}`}
            value={draft}
            maxLength={MAX_PROFILE_NAME}
            onChange={(e) => setDraft(e.target.value)}
            ref={nameField}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                finish(false);
              }
            }}
            containerClassName="min-w-48 flex-1"
          />
          <Button type="submit" variant="primary" icon={<Check size={20} />}>
            Save name
          </Button>
          <Button icon={<X size={20} />} onClick={() => finish(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        // What it changes goes under its name; on a phone, under its buttons too, the whole width of the row.
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 md:grid md:grid-cols-[minmax(0,1fr)_auto]">
          <span className="flex min-w-32 flex-1 flex-wrap items-center gap-x-2 font-medium md:self-end">
            {profile.name}
            {active ? (
              <span className="inline-flex items-center gap-1 text-(length:--mc-text-sm) font-semibold text-accent">
                <Check size={16} strokeWidth={3} aria-hidden="true" />
                In use
              </span>
            ) : null}
          </span>
          <span className="text-(length:--mc-text-sm) leading-snug text-muted max-md:order-last max-md:basis-full md:self-start">
            {profileWords(profile, DEFAULT_SETTINGS)}
          </span>
          <span className="flex items-center gap-(--mc-size-gap) md:col-start-2 md:row-span-2 md:row-start-1">
            {active ? (
              <Button aria-label={`Stop using ${profile.name}`} onClick={onStop}>
                Stop
              </Button>
            ) : (
              <Button aria-label={`Use ${profile.name}`} onClick={onUse}>
                Use
              </Button>
            )}
            <Button
              variant="quiet"
              iconOnly
              icon={<Pencil size={20} />}
              aria-label={`Rename ${profile.name}`}
              onClick={() => {
                setDraft(profile.name);
                setRenaming(true);
              }}
            />
            <Button
              variant="quiet"
              iconOnly
              icon={<Trash2 size={20} />}
              aria-label={`Delete ${profile.name}`}
              onClick={onDelete}
            />
          </span>
        </div>
      )}
    </li>
  );
}
