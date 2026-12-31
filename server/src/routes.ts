/** The deployed Worker's routes. */
import type { HealthBody } from "../../shared/api";
import { json, type Route } from "./app";
import { accessLogRoutes } from "./routes/accessLog";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";
import { assignmentRoutes } from "./routes/assignments";
import { authRoutes } from "./routes/auth";
import { billingRoutes } from "./routes/billing";
import { boardRoutes } from "./routes/boards";
import { cardRoutes } from "./routes/cards";
import { caseloadRoutes } from "./routes/caseload";
import { classRoutes } from "./routes/classes";
import { goalRoutes } from "./routes/goals";
import { folderRoutes } from "./routes/folders";
import { givenRoutes } from "./routes/given";
import { invitationRoutes } from "./routes/invitations";
import { joinRoutes } from "./routes/join";
import { licenseRoutes } from "./routes/licenses";
import { liveRoutes } from "./routes/live";
import { memberRoutes } from "./routes/members";
import { peopleRoutes } from "./routes/people";
import { schoolClassRoutes } from "./routes/schoolClasses";
import { profileRoutes } from "./routes/profiles";
import { readyRoutes } from "./routes/ready";
import { shareRoutes } from "./routes/shares";
import { studentRoutes } from "./routes/students";
import { workRoutes } from "./routes/work";

export const routes: readonly Route[] = [
  { method: "GET", path: "/api/health", handler: () => json({ status: "ok" } satisfies HealthBody) },
  ...authRoutes,
  ...billingRoutes,
  ...invitationRoutes,
  ...classRoutes,
  ...studentRoutes,
  ...peopleRoutes,
  ...caseloadRoutes,
  ...adminRoutes,
  ...schoolClassRoutes,
  ...memberRoutes,
  ...joinRoutes,
  ...cardRoutes,
  ...boardRoutes,
  ...folderRoutes,
  ...assignmentRoutes,
  ...shareRoutes,
  ...givenRoutes,
  ...workRoutes,
  ...liveRoutes,
  ...profileRoutes,
  ...goalRoutes,
  ...licenseRoutes,
  ...accessLogRoutes,
  ...accountRoutes,
  ...readyRoutes,
];
