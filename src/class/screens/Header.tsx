/**
 * The bar every page of the class area shares: where one can go, as tabs with the one shown marked, and at the end the
 * board, the settings and the account. One row on a laptop; on a phone, or with large text, the tabs are a row of their
 * own, which scrolls sideways when they don't fit.
 */
import {
  BadgeCheck,
  Building2,
  ClipboardList,
  LayoutGrid,
  MailPlus,
  PenLine,
  ShieldCheck,
  Undo2,
  UserRoundSearch,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { MeBody } from "../../../shared/auth";
import { Tooltip } from "../../ui/base";
import { FOCUS_RING, ICON, TARGET, TRANSITION } from "../../ui/base/styles";
import { Logo } from "../../ui/brand/Logo";
import { studentOnly } from "../logic/account";
import { actingStudent } from "../logic/acting";
import { inDemo, type Route } from "../logic/router";
import type { Session } from "../logic/session";
import { administered, inSchool } from "../logic/tiers";
import { AccountButton } from "./Account";
import { Display } from "./Display";
import { TabRow, type RowTab } from "./TabRow";

interface Tab {
  to: Route;
  label: string;
  /** Its name when the words alone don't say enough; it starts with them. */
  name?: string;
  icon: ReactNode;
  /** The pages it is the way to, itself first. */
  pages: readonly Route["name"][];
}

const CLASSES: Tab = {
  to: { name: "classes" },
  label: "Classes",
  icon: <Users />,
  pages: [
    "classes",
    "new-class",
    "students",
    "add-students",
    "people",
    "joining",
    "class-settings",
    "access-log",
    "work",
    "marking",
    "live",
    "goals",
    "goal",
    "report",
  ],
};
const ASSIGNMENTS: Tab = {
  to: { name: "assignments" },
  label: "Assignments",
  icon: <ClipboardList />,
  pages: ["assignments", "shared-copy", "assignment-form", "assignment-settings", "assignment-give"],
};
const BOARDS: Tab = { to: { name: "boards" }, label: "My boards", icon: <LayoutGrid />, pages: ["boards"] };
const CASELOAD: Tab = {
  to: { name: "caseload" },
  label: "Caseload",
  icon: <UserRoundSearch />,
  pages: ["caseload", "caseload-student"],
};
const ADMIN: Tab = {
  to: { name: "admin" },
  label: "Admin",
  icon: <ShieldCheck />,
  pages: ["admin", "admin-organization"],
};
const INVITATIONS: Tab = {
  to: { name: "invitations" },
  label: "Invitations",
  icon: <MailPlus />,
  pages: ["invitations"],
};
const LICENSES: Tab = { to: { name: "licenses" }, label: "Licenses", icon: <BadgeCheck />, pages: ["licenses"] };

/** What this person can go to. In the demo, what belongs to a signed-in teacher isn't there. */
function tabsFor(me: MeBody | null): Tab[] {
  if (!me) return [];
  const demo = inDemo();
  const teaching = !demo && !studentOnly(me);
  const schools = demo ? [] : administered(me);
  return [
    CLASSES,
    ...(teaching ? [ASSIGNMENTS, BOARDS] : []),
    ...(inSchool(me) ? [CASELOAD] : []),
    ...(schools.length ? [ADMIN] : []),
    ...schools.map((o): Tab => ({
      to: { name: "school", organizationId: o.id },
      // A school's name can be as long as the bar: the tab's name says it whole, and so does its page.
      label: schools.length > 1 ? o.name : o.kind === "district" ? "District" : "School",
      name: schools.length > 1 ? o.name : `${o.kind === "district" ? "District" : "School"}: ${o.name}`,
      icon: <Building2 />,
      pages: ["school"],
    })),
    ...(me.user.owner ? [INVITATIONS, LICENSES] : []),
  ];
}

/** As the row shows it: marked on its own page, and on the pages under it. */
function asRowTab(tab: Tab, route: Route): RowTab {
  const school = tab.to.name === "school" ? tab.to.organizationId : "";
  const here =
    tab.pages.includes(route.name) && (route.name !== "school" || !school || route.organizationId === school);
  return {
    key: school || tab.to.name,
    to: tab.to,
    label: tab.label,
    name: tab.name,
    icon: tab.icon,
    current: here && (route.name === tab.to.name ? "page" : "true"),
  };
}

const PLAIN = `inline-flex shrink-0 items-center justify-center gap-2 rounded-(--mc-radius) px-3 font-medium text-fg no-underline hover:bg-control-hover @max-[48rem]:px-0 ${TARGET} ${TRANSITION} ${FOCUS_RING}`;

/** A way out of the class area: its words on a laptop, its picture alone on a phone. */
function Way({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Tooltip label={label} placement="bottom">
      <a href={href} aria-label={label} className={PLAIN}>
        <span aria-hidden="true" className={ICON}>
          {icon}
        </span>
        <span aria-hidden="true" className="@max-[48rem]:hidden">
          {label}
        </span>
      </a>
    </Tooltip>
  );
}

export function Header({ session, route }: { session: Session | null; route: Route }) {
  const me = session?.status === "signed-in" ? session.me : null;
  const tabs = tabsFor(me);
  return (
    <header
      data-print="hide"
      data-scan-region="page"
      aria-label="AbleMath"
      className="@container border-0 border-b border-solid border-line bg-raised px-[min(1rem,4vw)]"
    >
      <div className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-(--mc-size-gap) py-1.5">
        <Logo size="1.75rem" className="me-3" />
        <nav
          aria-label="AbleMath"
          className={`min-w-0 flex-1 @max-[48rem]:order-last @max-[48rem]:basis-full ${tabs.length ? "" : "@max-[48rem]:hidden"}`}
        >
          {tabs.length ? <TabRow group="class-area" tabs={tabs.map((tab) => asRowTab(tab, route))} /> : null}
        </nav>
        <div className="ms-auto flex items-center gap-(--mc-size-gap)">
          {actingStudent() ? <Way href="/class" label="Back to my classes" icon={<Undo2 />} /> : null}
          <Way href="/" label="Back to the board" icon={<PenLine />} />
          <Display />
          {me && !inDemo() ? <AccountButton me={me} /> : null}
        </div>
      </div>
    </header>
  );
}
