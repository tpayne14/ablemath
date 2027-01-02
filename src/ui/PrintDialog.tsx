import { Suspense, useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { PrintSheet } from "../canvas";
import { pageName, type Page, type ObjectId, type WorkspaceDocument } from "../doc/types";
import { useMediaQuery } from "../settings/settings";
import { Button, Dialog, SegmentedControl, Switch } from "./base";
import { pagesToPrint, type PrintScope } from "./print";

/** The last choices, kept for the session (not saved in settings). */
let lastScope: PrintScope = "this";
let lastWorksheet = false;

interface PrintDialogProps {
  open: boolean;
  onClose(): void;
  onPrint(scope: PrintScope, worksheet: boolean): void;
  pages: readonly Page[];
  /** The page being looked at. */
  page: ObjectId;
  /** What is printed of a page, for the picture of it. */
  printed(page: ObjectId, worksheet: boolean): WorkspaceDocument | null;
  /** Set when the dialog is opened by a worksheet command: the switch starts on. */
  worksheet?: boolean;
}

/**
 * "Print": which pages, plain or a blank worksheet (Track E step E2), with the paper beside the choices so nobody prints
 * to find out. The browser's own print dialog follows, and it can save a PDF.
 */
export function PrintDialog(props: PrintDialogProps) {
  return props.open ? <OpenPrintDialog {...props} /> : null;
}

function OpenPrintDialog({ onClose, onPrint, pages, page, printed, worksheet }: PrintDialogProps) {
  const [scope, setScope] = useState<PrintScope>(lastScope);
  const [sheet, setSheet] = useState(worksheet || lastWorksheet);
  /** Which of the sheets is in the picture, and which way it came. */
  const [at, setAt] = useState({ index: 0, from: "" });
  const pagesId = useId();
  const phone = useMediaQuery("(width < 48rem)");
  const chosen: PrintScope = pages.length < 2 ? "this" : scope;
  const ids = pagesToPrint(pages, page, chosen);
  const index = Math.min(at.index, ids.length - 1);
  const shown = ids[index] ?? page;
  const sheetDoc = useMemo(() => printed(shown, sheet), [printed, shown, sheet]);
  const turn = (step: 1 | -1) =>
    setAt({
      index: (index + step + ids.length) % ids.length,
      from: step > 0 ? "mc-arrive-end" : "mc-arrive-start",
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Print"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={<Printer size={18} />}
            onClick={() => {
              lastScope = chosen;
              lastWorksheet = sheet;
              onPrint(chosen, sheet);
              onClose();
            }}
          >
            Print
          </Button>
        </>
      }
    >
      <div className="flex gap-6 max-md:flex-col">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {pages.length > 1 ? (
            <div className="flex flex-col items-start gap-1.5">
              <span id={pagesId} className="font-medium">
                Pages
              </span>
              <SegmentedControl
                aria-labelledby={pagesId}
                className="seg"
                options={[
                  { value: "this", label: "This page" },
                  { value: "all", label: `All pages (${pages.length})` },
                ]}
                value={scope}
                onValueChange={(value) => {
                  setScope(value);
                  setAt({ index: 0, from: "" });
                }}
              />
            </div>
          ) : null}
          <Switch
            label="Blank worksheet"
            description="A copy to hand out: only what was added in Teacher mode and the page's background, with a line for a name and date."
            checked={sheet}
            onCheckedChange={setSheet}
            className="-mx-3 w-[calc(100%+1.5rem)]!"
          />
          <p className="m-0 text-(length:--mc-text-sm) leading-snug text-muted">
            To make a file, choose Save as PDF in the print window that opens next. Nothing is uploaded.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2 overflow-hidden rounded-(--mc-radius-lg) bg-surface-2 px-5 pt-5 pb-2">
          <div key={`${shown} ${sheet}`} className={at.from || "mc-arrive"}>
            <Suspense fallback={null}>
              <PrintSheet
                document={sheetDoc}
                name={pageName({ pages }, shown)}
                index={index}
                total={ids.length}
                worksheet={sheet}
                width={phone ? 168 : 224}
              />
            </Suspense>
          </div>
          <div className="flex min-h-(--mc-size-target) items-center gap-1 text-(length:--mc-text-sm) text-muted">
            {ids.length > 1 ? (
              <Button
                variant="quiet"
                iconOnly
                icon={<ChevronLeft size={20} className="rtl:-scale-x-100" />}
                aria-label="Show the page before"
                onClick={() => turn(-1)}
              />
            ) : null}
            <span aria-live="polite" className="min-w-20 text-center tabular-nums">
              {ids.length > 1 ? `${index + 1} of ${ids.length}` : pageName({ pages }, shown)}
            </span>
            {ids.length > 1 ? (
              <Button
                variant="quiet"
                iconOnly
                icon={<ChevronRight size={20} className="rtl:-scale-x-100" />}
                aria-label="Show the next page"
                onClick={() => turn(1)}
              />
            ) : null}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
