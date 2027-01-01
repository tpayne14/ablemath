import "@fontsource-variable/lexend/index.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/opendyslexic/400.css";
import "@fontsource/opendyslexic/700.css";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { CLASS_AREA_PATH, CLASSES_ON } from "./classesOn";
import { startMotion } from "./ui/base/motion";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { workspace } from "./doc/workspace";
import { AbleMathDB } from "./persistence/autosave";
import { watchStudentDevice } from "./persistence/studentDevice";
import { enforceTrustedTypes, trustedTypesReport } from "./security/trustedTypes";
import { startServiceWorker } from "./pwa/start";

function openDatabase(): AbleMathDB | null {
  try {
    return typeof indexedDB === "undefined" ? null : new AbleMathDB();
  } catch {
    return null;
  }
}

if (import.meta.env.VITE_E2E) {
  // Read-only hook for the Playwright suite (only in `vite build --mode e2e`).
  (window as unknown as { __ablemath: unknown }).__ablemath = { workspace, trustedTypes: trustedTypesReport };
  // What comes and goes does it through the same code, in no time, so a test that measures a button never catches it half
  // way in. e2e/motion.spec.ts asks for the real speeds.
  if (!(window as unknown as { __realMotion?: boolean }).__realMotion)
    for (const name of ["--mc-duration", "--mc-duration-slow", "--mc-duration-exit"])
      document.documentElement.style.setProperty(name, "0ms");
}

// Trusted Types are required (canvas plan step 16; the owner's decision D3).
enforceTrustedTypes();
// What comes and goes does it smoothly (Settings → Motion turns it off).
startMotion();
// A student's things on a shared device whose time is over are cleared, whatever page is opened next.
watchStudentDevice();
// Opening and reloading with no internet: in a built app only (vite.config.ts says which builds).
if (import.meta.env.VITE_SW_ON) startServiceWorker();

const root = document.getElementById("root")!;

// Classes (/class, /join) and the plans (/plans) are their own area, downloaded only there: the free app downloads none of src/class and
// sends nothing to /api. Without classes (src/classesOn.ts) those addresses are the board, and the area isn't built.
const classAddress = CLASS_AREA_PATH.test(window.location.pathname);
if (CLASSES_ON && classAddress) {
  void import("./class/start").then(({ start }) => start(root));
} else {
  // The query and the part after # go too: a joining link's code is no use here.
  if (classAddress) window.history.replaceState(null, "", "/");
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary scope="app">
        <App db={openDatabase()} />
      </ErrorBoundary>
    </StrictMode>,
  );
}
