/**
 * A class whose license has ended: read-only (the controls ask useReadOnly.ts). The notice says why, until when the
 * class is kept and where the download is.
 */
import { useContext, useId, type ReactNode } from "react";
import { readOnly } from "../../logic/keeping";
import type { ClassBody } from "../../../../shared/classes";
import { Hint } from "../goals/fields";
import { useSession } from "../../logic/session";
import { may } from "../../logic/permissions";
import { readOnlyWords } from "./words";
import { ReadOnlyContext } from "./useReadOnly";
import { DownloadClass } from "./Download";
import { isOwnSpace } from "../../logic/tiers";
import { Banner, Go, PRIMARY_LINK } from "../ui";

export function ReadOnly({ organizationId, children }: { organizationId: string; children: ReactNode }) {
  const id = useId();
  const off = useSession((s) => s.session.status === "signed-in" && readOnly(s.session.me, organizationId));
  return <ReadOnlyContext value={off ? id : null}>{children}</ReadOnlyContext>;
}

export function ReadOnlyNotice({ c }: { c: ClassBody }) {
  const id = useContext(ReadOnlyContext);
  const me = useSession((s) => (s.session.status === "signed-in" ? s.session.me : null));
  if (!id || !me) return null;
  const until = me.organizations.find((o) => o.id === c.organizationId)?.license?.until ?? null;
  return (
    <>
      <Banner
        tone="locked"
        id={id}
        actions={
          <>
            {may(c).manage ? <DownloadClass c={c} userId={me.user.id} /> : null}
            {isOwnSpace(me, c.organizationId) && may(c).manage ? (
              <Go to={{ name: "plans" }} className={PRIMARY_LINK}>
                Subscribe
              </Go>
            ) : null}
          </>
        }
      >
        {readOnlyWords(until, c.deleteOn)}
      </Banner>
      <Hint context={{ kind: "mode", mode: "keeping" }} />
    </>
  );
}
