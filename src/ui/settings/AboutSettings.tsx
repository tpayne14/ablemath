import { Cloud, ExternalLink, HardDrive, Mic, Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { CLASSES_ON } from "../../classesOn";
import { ICON } from "../base/styles";
import { Logo } from "../brand/Logo";
import { Group, Note, Row } from "./parts";

/** What happens to one kind of thing: its picture, its name and a few plain words. */
function Fact({ icon, name, children }: { icon: ReactNode; name: string; children: ReactNode }) {
  return (
    <Row>
      <div className="flex gap-3">
        <span aria-hidden="true" className={`${ICON} h-6 text-accent`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="m-0 font-medium">{name}</p>
          <p className="m-0 mt-0.5 text-(length:--mc-text-sm) leading-snug text-muted">{children}</p>
        </div>
      </div>
    </Row>
  );
}

const LINK = "text-accent underline underline-offset-2";

/** Settings → Privacy: what is kept, where, and what leaves the device. */
export function PrivacySettings() {
  return (
    <>
      <p className="m-0">AbleMath has no tracking and no ads.</p>
      <Group>
        <Fact icon={<HardDrive />} name="Your board">
          {CLASSES_ON ? "The board you use without signing in" : "Your board"} is saved only in this browser, on this
          device. Use Save file to keep a copy or move it to another device.
        </Fact>
        {CLASSES_ON ? (
          <Fact icon={<Cloud />} name="Class work">
            In a class you are signed in to, class work is also kept on AbleMath's server, and so are a teacher's My
            boards.{" "}
            <a href="/class/about-for-schools" target="_blank" rel="noopener" className={LINK}>
              What is stored and who can see it (opens in a new tab)
            </a>
          </Fact>
        ) : null}
        <Fact icon={<Volume2 />} name="Reading aloud">
          Reading aloud uses a voice on this device unless you choose another, so the words being read are not sent
          anywhere. An online voice, if you choose one, sends them to Google or Microsoft, the maker of your browser.
        </Fact>
        <Fact icon={<Mic />} name="Voice input">
          Voice input sends what you say to the maker of your browser while the mic is on: Google or Microsoft in Chrome
          and Edge, and Safari may send it to Apple.
        </Fact>
      </Group>
    </>
  );
}

/** A page elsewhere, as a row of its own. */
function LinkRow({
  href,
  name,
  caption,
  outside,
}: {
  href: string;
  name: string;
  caption?: string;
  outside?: boolean;
}) {
  return (
    <div className="py-1">
      <a
        href={href}
        target="_blank"
        rel={outside ? "noopener noreferrer" : "noopener"}
        className="group -mx-3 flex min-h-(--mc-size-target) items-center justify-between gap-4 rounded-(--mc-radius) px-3 py-2 text-fg no-underline transition-[background-color] duration-(--mc-duration-fast) hover:bg-control-hover"
      >
        <span className="min-w-0">
          <span className="block font-medium group-hover:text-accent">
            {name}
            <span className="sr-only"> (opens in a new tab)</span>
          </span>
          {caption ? (
            <span className="mt-0.5 block text-(length:--mc-text-sm) leading-snug text-muted">{caption}</span>
          ) : null}
        </span>
        <span aria-hidden="true" className={`${ICON} text-muted group-hover:text-accent`}>
          <ExternalLink />
        </span>
      </a>
    </div>
  );
}

const CODE = "https://github.com/tpayne14/ablemath";

/** Settings → About: what AbleMath is, its source (the AGPL's offer, section 13) and what it is built with. */
export function AboutSettings() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Logo size="2.5rem" />
        <p className="m-0">
          AbleMath is free software, released under the GNU Affero General Public License, version 3 or any later
          version. You can read, run and change its source code.
        </p>
      </div>
      <Group>
        <LinkRow href={CODE} name="Source code" outside />
        <LinkRow href={`${CODE}/blob/main/LICENSE`} name="The license" outside />
        {CLASSES_ON ? <LinkRow href="/plans" name="Plans and prices for classes" /> : null}
        <LinkRow
          href="https://github.com/liblouis/liblouis"
          name="liblouis"
          caption="Writes the braille for words: free software under the GNU Lesser General Public License."
          outside
        />
        <LinkRow href="/liblouis/COPYING.LESSER" name="The license of liblouis" />
      </Group>
      <Note>These pages open in a new tab.</Note>
    </>
  );
}
