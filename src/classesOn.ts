/// <reference types="vite/client" />
/**
 * The one switch for everything the public site doesn't have yet: classes, accounts, plans and prices, and every way
 * to them (docs/hosting.md, "What the public site has"). On only in a build made with `VITE_CLASSES=on`: the
 * `redesign` preview, the class test bench and the offline suite. Off, the class area isn't even in the built files.
 */
export const CLASSES_ON = import.meta.env.VITE_CLASSES === "on";

/** The addresses that belong to the class area: /class, /join and /plans. */
export const CLASS_AREA_PATH = /^\/(class|join|plans)(\/|$)/;
