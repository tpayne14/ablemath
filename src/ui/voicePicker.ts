/** A way from anywhere in the app to the voice picker (Settings, Reading aloud). The app says how to open it. */
let open: (() => void) | null = null;

export function registerVoicePicker(handler: () => void): () => void {
  open = handler;
  return () => {
    if (open === handler) open = null;
  };
}

export function openVoicePicker(): void {
  open?.();
}
