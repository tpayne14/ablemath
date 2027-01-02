import { flushSync } from "react-dom";
import { useSettings, type SettingsValues } from "../../settings/settings";
import { crossfadePage } from "../base/motion";

/** Changes a setting the whole page is drawn with (the theme, the font, the size of its buttons) as one soft fade. */
export function changeLook(values: Partial<SettingsValues>) {
  crossfadePage(() => flushSync(() => useSettings.getState().update(values)));
}
