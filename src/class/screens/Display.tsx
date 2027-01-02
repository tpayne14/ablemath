/**
 * The settings that change how the pages look, behind the same gear as the board's and from the same settings store, so
 * what is chosen on the board holds here too and the other way round.
 */
import { Settings } from "lucide-react";
import { useState } from "react";
import { Button, Dialog } from "../../ui/base";
import { ProfileSelect } from "../../ui/shell/ProfileSelect";
import { ButtonSizeRow, FontRow, TextSizeRow, ThemeRow } from "../../ui/shell/settingRows";

export function Display() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="quiet"
        iconOnly
        icon={<Settings size={20} />}
        aria-label="Display settings"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <Dialog
        size="panel"
        open={open}
        title="Display settings"
        description="The same as on the board."
        onClose={() => setOpen(false)}
      >
        <div className="flex flex-col gap-4">
          {/* A profile turns on switch scanning, dwell and the rest of what goes with them, as on the board. */}
          <ProfileSelect className="flex-wrap justify-between" />
          <ThemeRow />
          <TextSizeRow />
          <ButtonSizeRow />
          <FontRow />
        </div>
      </Dialog>
    </>
  );
}
