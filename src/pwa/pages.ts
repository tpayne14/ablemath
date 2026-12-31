/**
 * Which precached page answers a navigation when the app's service worker (./sw.ts) handles it, or null to leave it
 * to the network. Every screen is the same `index.html`, except that the joining pages have their own headers (the
 * camera is allowed there: public/_headers), so a copy of the page fetched from `/join` is kept beside it.
 */
import { CLASS_AREA_PATH, CLASSES_ON } from "../classesOn";

export type AppPage = "index.html" | "join";

export function appPage(pathname: string): AppPage | null {
  // The server, the built files, and anything that names a file: never answered with a page.
  if (/^\/(api|assets)(\/|$)/.test(pathname) || /\.[^/]*$/.test(pathname)) return null;
  // Without classes there are no such pages (src/classesOn.ts): the network answers, and the app goes to `/`.
  if (!CLASSES_ON && CLASS_AREA_PATH.test(pathname)) return null;
  // The same test as the `/join*` rule in public/_headers.
  return pathname.startsWith("/join") ? "join" : "index.html";
}
