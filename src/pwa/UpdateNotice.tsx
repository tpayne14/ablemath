import { Button } from "../ui/base";
import { dismissUpdate, takeUpdate, useUpdate } from "./update";
import { NOTICE } from "../ui/base/styles";
import { UPDATE_WORDS } from "./words";

/**
 * "A new version is ready": at the bottom of the page, or under the top row of a board, whose bottom is where its tools
 * are. Out of the way, and it never takes the focus. The live region is on
 * the page from the start so that what appears in it is announced, politely.
 */
export function UpdateNotice() {
  const { waiting, otherTabs, dismissed } = useUpdate();
  const shown = waiting !== null && !dismissed;
  return (
    <div
      role="status"
      data-scan-region="update"
      data-testid="update-notice"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 [body:has([data-shell])_&]:top-[calc(var(--mc-size-target)+1.5rem)] [body:has([data-shell])_&]:bottom-auto print:hidden"
    >
      {shown ? (
        <div
          role="group"
          data-anim="drop"
          aria-label={UPDATE_WORDS.label}
          className={`flex-wrap font-sans leading-(--mc-leading) ${NOTICE}`}
        >
          <p className="m-0 max-w-full">{otherTabs ? UPDATE_WORDS.otherTabs : UPDATE_WORDS.ready}</p>
          <Button variant="primary" size="key" onClick={takeUpdate}>
            {UPDATE_WORDS.reload}
          </Button>
          <Button variant="quiet" size="key" onClick={dismissUpdate}>
            {UPDATE_WORDS.later}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
