/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_E2E?: string;
  /** "on": the build has classes, accounts and plans (src/classesOn.ts). */
  readonly VITE_CLASSES?: string;
}
