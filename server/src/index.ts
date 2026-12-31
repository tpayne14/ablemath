/** The deployed entry of the `ablemath-api` Worker (wrangler.jsonc). It never imports anything made for tests. */
import { createApp } from "./app";
import { cancelLeftSubscriptions } from "./billing";
import { retryCleanups } from "./boards";
import { deleteExpired } from "./cleanup";
import type { Env } from "./env";
import { deleteEndedSpaces, deleteLeftBoards, deleteStudentAccounts, deleteUnusedAccounts } from "./retention";
import { routes } from "./routes";
import { deleteEndedClasses } from "./yearEnd";

const app = createApp(routes);

export default {
  fetch: app,
  // Once a day (wrangler.jsonc).
  async scheduled(_controller, env) {
    const now = Date.now();
    await deleteExpired(env.DB, now);
    await deleteEndedClasses(env.DB, now);
    // Staff data (retention.ts). After the classes, so what waited for one goes the same day.
    await deleteLeftBoards(env.DB, now);
    await deleteEndedSpaces(env.DB, now);
    await deleteUnusedAccounts(env.DB, now);
    await deleteStudentAccounts(env.DB, now);
    await retryCleanups(env);
    await cancelLeftSubscriptions(env);
  },
} satisfies ExportedHandler<Env>;

export { BoardRoom } from "./boardRoom";
export { ClassRoom } from "./classRoom";
