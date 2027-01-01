import { Component, type ErrorInfo, type ReactNode } from "react";
import { workspace } from "../doc/workspace";
import { announce } from "../a11y/announcer";
import { useSaveStatus } from "../persistence/autosave";
import { downloadDocument } from "../persistence/file";
import { BUTTON_BASE } from "./base/styles";

/**
 * The safety net for errors (the owner's request, 1 December 2026): an error while something is drawn no
 * longer takes the whole page down (the blank page of 30 November). Around the board, the toolbars and panels
 * stay and the board's place says what happened, with a button that brings it back; around the whole app, a
 * page that says what happened, with Reload. Either way the work is kept: the board's document lives in the
 * store, not in what's drawn, and autosave writes what's waiting when the app stops.
 *
 * Nothing about the error leaves the device (Guiding rule 2): it goes to the browser's console only.
 */

type Props = {
  /** "board": in the board's place, keeping the rest of the app; "app": the whole page. */
  scope: "board" | "app";
  children: ReactNode;
};

type State = { failed: boolean; error?: Error };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(error: Error): State {
    return { failed: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`AbleMath caught an error (${this.props.scope}).`, error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.scope === "board" ? (
      <BoardStopped error={this.state.error} onRetry={() => this.setState({ failed: false, error: undefined })} />
    ) : (
      <AppStopped error={this.state.error} />
    );
  }
}

/** What's said about the work: kept, and saved on this device when it can be. */
function workKept(): string {
  return useSaveStatus.getState().status === "unavailable"
    ? "Your work is still here, but this browser can't keep it after a reload: save a copy to a file first."
    : "Your work is saved on this device.";
}

/**
 * The error screens (docs/dialogs-plan.md, step 4; the design canvas's ErrorScreen): one centered card, a
 * warning icon with the words, one main action, and the details tucked away for a teacher or helper.
 *
 * Plain markup with the token classes only, on purpose: no base components, no settings hooks, nothing that
 * can fail the way the app just did, so it still draws when the rest has crashed.
 */
const BUTTON = `${BUTTON_BASE} min-h-(--mc-size-target-key) px-4 text-(length:--mc-text-base)`;
const PRIMARY = `${BUTTON} border-transparent bg-accent bg-(image:--mc-accent-fill) bg-origin-border text-accent-fg shadow-(--mc-shadow-sm) hover:bg-accent-strong hover:bg-none`;
const PLAIN = `${BUTTON} border-control-edge bg-control text-fg hover:bg-control-hover`;

function save() {
  const name = downloadDocument(workspace.store.getState().doc);
  announce(`Saved a copy named ${name} to your downloads.`);
}

function ErrorCard({
  title,
  words,
  error,
  testId,
  whole = false,
  buttons,
}: {
  title: string;
  words: string;
  error: Error | undefined;
  testId: string;
  /** The card has the whole window, not only the board's place. */
  whole?: boolean;
  buttons: ReactNode;
}) {
  const detail = `${error?.name ?? "Error"}: ${error?.message ?? "unknown"} · ${new Date().toLocaleString()}`;
  return (
    <div
      className={`flex items-center justify-center bg-bg p-4 text-fg ${whole ? "min-h-dvh" : "min-h-full"}`}
      data-testid={testId}
    >
      <section
        role="alert"
        aria-labelledby={`${testId}-title`}
        data-anim="rise"
        className="flex w-130 max-w-full flex-col gap-4 rounded-(--mc-radius-xl) border border-solid border-line bg-raised p-(--mc-pad) shadow-(--mc-shadow-lg)"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-8 text-warn"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />
        </svg>
        <h1 id={`${testId}-title`} className="m-0 text-(length:--mc-text-xl) leading-tight font-bold tracking-title">
          {title}
        </h1>
        <p className="m-0">{words}</p>
        <div className="flex flex-wrap gap-2">{buttons}</div>
        <details className="group text-(length:--mc-text-sm) text-muted">
          <summary className="flex min-h-(--mc-size-target) cursor-pointer list-none items-center gap-2 rounded-(--mc-radius) hover:text-fg">
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-4 shrink-0 group-open:rotate-90"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
            What happened (for a teacher or helper)
          </summary>
          <p className="mt-2 font-mono break-words">{detail}</p>
        </details>
      </section>
    </div>
  );
}

function BoardStopped({ onRetry, error }: { onRetry(): void; error: Error | undefined }) {
  return (
    <ErrorCard
      testId="board-stopped"
      error={error}
      title="The board stopped"
      words={`Something went wrong while drawing it. ${workKept()} Show the board again to carry on. If it keeps stopping, reload.`}
      buttons={
        <>
          <button type="button" className={PRIMARY} onClick={onRetry}>
            Show the board again
          </button>
          <button type="button" className={PLAIN} onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className={PLAIN} onClick={save}>
            Save a copy
          </button>
        </>
      }
    />
  );
}

function AppStopped({ error }: { error: Error | undefined }) {
  return (
    <ErrorCard
      testId="app-stopped"
      whole
      error={error}
      title="AbleMath stopped"
      words={`Something went wrong. ${workKept()} Reload to carry on where you left off.`}
      buttons={
        <>
          <button type="button" className={PRIMARY} onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className={PLAIN} onClick={save}>
            Save a copy
          </button>
        </>
      }
    />
  );
}
