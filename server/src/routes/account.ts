/** Deleting one's own account (account.ts). */
import { deleteAccount } from "../account";
import { json, type Route } from "../app";
import { cancelLeftSubscriptions } from "../billing";
import { retryCleanups } from "../boards";
import { requireUser } from "../http";
import { classesOf, disconnect, disconnectStudents } from "../liveRooms";
import { CLEARED_SESSION_COOKIE } from "../sessions";
import { linkedStudents } from "../studentLinks";

export const accountRoutes: readonly Route[] = [
  {
    // Only ever the account signed in: nothing in the request says whose.
    method: "DELETE",
    path: "/api/me",
    async handler(context) {
      const userId = await requireUser(context);
      const who = { role: "staff", id: userId } as const;
      const classes = await classesOf(context.env.DB, who);
      const studying = await linkedStudents(context.env.DB, userId);
      await deleteAccount(context.env.DB, userId, context.now);
      await disconnect(context.env, who, classes);
      await disconnectStudents(context.env, studying);
      await retryCleanups(context.env, 40);
      // A space that went with the account stops being charged now; the daily run tries again if this fails.
      await cancelLeftSubscriptions(context.env);
      return json({ status: "ok" }, 200, { "Set-Cookie": CLEARED_SESSION_COOKIE });
    },
  },
];
