# Account tiers: plan (Phase 3, step T)

**Written:** 30 December 2026, by the Opus planner, from the owner's answers of the same day. Built by Sonnet subagents in the steps below. Status is kept in [`phase3-handoff.md`](pm/phase3-handoff.md) and on the [board](pm/board.md).

## 1. What the owner decided (30 December 2026)

There are three tiers, each costing more than the one before. Each includes everything in the tiers below it.

| Tier                                 | Who                                               | What it adds                                                                                                                                                                                                            | Price                                                                                                     |
| ------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Free**                             | Anyone; signing in is needed only to join a class | The whole free app, as today: one board kept in the browser, and download and open of board files. A signed-in free account can be a student in any number of classes ("Classes I'm in").                               | Free                                                                                                      |
| **Individual Educator**              | One teacher, paying for themself                  | Everything built so far: classes, assignments, live class, marking, supports, goals, IEP reports, My boards online **with folders**. No co-teachers and no case managers. No caps on classes or students.               | $60 a year or $7 a month. A 30-day free trial with real classes, no card.                                 |
| **School** and **District** licenses | A school, or a district with several schools      | Everything in Individual Educator, plus **co-teachers** (the "aide" role goes; aides become co-teachers, who can do everything the teacher does), **case managers** and **admins** at two levels (district and school). | Per teacher per year, below the Individual Educator price (about $40). Case managers and admins are free. |

The owner's answers, one by one:

- **No "more boards" tier.** Files already let a free user keep any number of boards.
- **Individual Educator:** no caps; the teacher alone keeps supports, goals and IEP reports. When their school later buys a license, **the teacher moves each class in** (students, work, supports, goals), the school then owns those records, and the unused part of their subscription is refunded. When they stop paying, their classes become **read-only as today** for a license that ends: readable and downloadable, nothing new, deleted on 31 August as usual, unlocked by paying again.
- **School and District:** a single school can buy, and so can a district. **Co-teachers and aides are one role, "co-teacher",** with full rights in the class.
- **Admins see everything freely:** every teacher, class and student, and every student's work, supports, goals and reports, across their school (school admin) or every school of the district (district admin). Each opening is logged, in a log **only admins can read** (not the teacher). This changes the earlier design, in which admins don't see students' work (roadmap 3.2).
- **Case managers** see all the data of the students on their caseload, **in every class the student is in** within the license, without being added to each class. **A case manager asks** for a student, and **an admin or any of the student's teachers approves**.
- **Free sign-up is open to anyone with Google.** Sign-up asks a neutral birth-year question. Under 13, no account is made on their own; such a student can only get one by joining a class or being added by a teacher, where the school consents for them (COPPA), as today.
- **Students get nothing more in a licensed class** than in the free tier: their class work is kept in the class, and their own board stays the free one in the browser.
- **Payment is by card through Stripe**, plus invoices for schools and districts (the 22 December decision). The owner makes the Stripe account once the LLC exists.

The planner's defaults, which the owner can change (none is a one-way door):

- **The birth year is not stored.** Only "13 or older" is kept, as the date it was confirmed. A "no" isn't remembered either, so the device doesn't hold a child's age. The question is neutral: a year picker with no default, and no hint that a later year is refused.
- **The trial is once per account.** It starts when the account makes its first class, lasts 30 days, and then works like a license that ended. A teacher who is a member of a licensed school doesn't need it.
- **The pilot's invitation rule** becomes a server setting, `SIGN_UP` = `invited` (today's rule) or `open`. The preview runs `open`. Google's test-user list still limits who can sign in until the Google app is published.
- **Stripe is built in test mode, switched off** until the owner adds its keys (`STRIPE_*` secrets). Until then the owner keeps switching licenses on by hand on the Licenses page, which also gets the tier.
- **A teacher who belongs to a licensed school** and also has Individual Educator keeps both: the school's classes go under the school, and their own classes under their own space, as spaces work today.
- **Free accounts made on their own** (not through a class) are kept, under the staff rule: deleted after 2 years unused, warned in the last 30 days. Only accounts made through a class code or a teacher-added email are deleted with their last class (SA1).
- **"13 or older" is not "adult".** The column is `users.age13_confirmed_at`. Starting the trial asks "I'm a teacher or tutor, 18 or older", kept as `trials.adult_confirmed_at`.
- **The admin-only log** is kept and deleted like the teacher-readable access log. A school admin reads its school's lines; a district admin, all of the district's.
- **Case managers** read everything a teacher can for a student on their caseload, and change that student's supports, goals and reports, and mark their work; never the roster, the class's settings or other students.
- **Which classes a case manager may ask about:** they ask by the student's name within their school or district; the request shows to the student's teachers and the admins.

**Added 31 December 2026 (planner's rulings from the test pass):** the owner invites the first admin of a school or district from the Licenses page, and a district admin manages the people of each of its schools as that school's admin does.

## 2. How it fits what is built

- **Spaces:** `organizations.kind` is `'school'` or `'individual'` today. A district adds `'district'`, and a school gets an optional `district_id` (a district's schools; one level only). An individual teacher's space stays `'individual'`.
- **Licenses:** `licenses` (from 0013) gets a `tier` (`'educator'`, `'school'`, `'district'`, or `'trial'`), a `source` (`'manual'`, `'stripe'`, `'trial'`), and Stripe's ids when it comes from Stripe. A district's license covers its schools. The live-license check (`server/src/licenses.ts`) stays the one place that says what a space may do. It gains a **feature check**: `may(space, "co-teachers" | "case-managers" | "admins")` is true only for a school or district license.
- **Roles:** `class_staff.role` drops `'aide'` (rows become `'co-teacher'`). Case managers stop being per class: a **caseload** (`caseloads (organization_id, student_id, user_id, approved_by, approved_at)`, plus `caseload_requests`) gives them every class of that student. The access rules (`server/src/access/rules.ts`) answer from the caseload instead of class membership. Admins get read access to everything in their school or district, logged through a new admin-only access log table, apart from the teacher-readable log.
- **Folders:** My boards (`server/src/boards.ts`) gets `folders (id, owner, parent_id, name)` and a board's `folder_id`. Paid accounts only. Free accounts don't have My boards at all.

## 3. The steps

### T1: papers and decisions (Sonnet builder, alongside T2)

1. `docs/roadmap.md`: the decision rows (one for the tiers, one for admins seeing everything, one for case managers across classes, one for open sign-up with the birth-year question, one for Stripe); items 3.2 (admins), 3.3 (licenses: the three tiers and prices) and the appendix's data table (the "13 or older" date, the Stripe customer id for paying adults; nothing about students); "Last updated".
2. `docs/security-design.md` section 0: admins' read access to everything and its admin-only log; case managers by caseload; a note to revisit sections 1 and on.
3. `docs/legal/` drafts (privacy policy, terms, data-privacy agreement, the COPPA approach) and new lawyer questions in `docs/legal/README.md`: the birth-year gate, admins seeing everything (FERPA "legitimate educational interest" is the district's call to define), Stripe as a processor, refunds and auto-renewal laws (California and others), and the trial.
4. `docs/admin-review.md` and its sources: the admin and case-manager access.
5. `docs/roadmap-teachers.html`: the tiers in plain words, statuses, both dates. Not republished: this account can't.
6. The T rows in `docs/pm/phase3-handoff.md`.

### T2: server (Sonnet builder)

1. **Migration `0020_tiers.sql`**, append-only, the access-log rebuild pattern where the action list changes (as 0012 to 0019), with `logMigration.test.ts`:
   - `organizations.kind` adds `'district'` (a table rebuild, keeping every row), and `district_id` on schools.
   - `licenses`: `tier`, `source`, `stripe_customer`, `stripe_subscription` (both nullable). Existing rows become `tier = 'school'` for school spaces and `'educator'` for individual ones, `source = 'manual'`.
   - `class_staff.role`: `'aide'` rows become `'co-teacher'`, and the CHECK drops `'aide'`.
   - `caseloads` and `caseload_requests`; existing per-class case-manager rows move into `caseloads`.
   - `users.age13_confirmed_at` (nullable). `trials (user_id PRIMARY KEY, started_on)`.
   - `board_folders`, and `folder_id` on boards.
   - `admin_access_log`: who (an admin), what (class, student or teacher), when.
2. **Sign-up** (`server/src/auth/accounts.ts`): with `SIGN_UP=open`, a verified Google address with no account may make one if the sign-in carried "13 or older" (`GET /api/auth/start?…&adult=1` after the question). Without it, the existing student paths only (a class code or a teacher-added email, from SA1). With `invited`, today's rule. A free account has no space and no My boards.
3. **Individual Educator:** making the first class without a space makes the teacher's individual space and starts the trial. Creating classes, assignments and My boards needs a live `educator`, `trial`, `school` or `district` license (the existing read-only rule otherwise). `POST /api/classes/:id/staff` and case-manager calls answer 403 with `{ reason: "needs-school-license" }` on an individual space.
4. **Moving a class into a school** (`POST /api/classes/:classId/move { organizationId }`): by its teacher, who must be a member of the target school; students are matched by school email or link and otherwise created in the school's space; work, supports, goals and marks move with them; logged in both spaces. A refund is T4's.
5. **Districts and admins:** a district admin is an admin of the district space and so of every school under it; a school admin of one school. Admin routes list teachers, classes and students across their reach, and admins may read every class, student, work, supports, goals and report there through the same routes teachers use, each read written to `admin_access_log` (read by admins only: `GET /api/admin/access-log`).
6. **Case managers:** `POST /api/caseload/requests { studentId }` (any member of the space), `POST /api/caseload/requests/:id/approve` and `…/decline` (an admin, or a teacher or co-teacher of the student), and `DELETE /api/caseload/:studentId/:userId` (an admin, a teacher of the student, or the case manager themself). The access rules let a case manager read and change what a teacher can for that student only, in every class of that student in the license.
7. **Folders:** the routes for making, renaming, moving and deleting folders (a deleted folder's boards move to its parent), and a board's folder. Paid only.
8. **The Licenses page's API** (`/api/operator/licenses`) takes the tier, and can make a district and attach schools.
9. Tests: the migration, a property test that each role reaches exactly what section 1 says (fast-check, as for student links), and the route tests. `server/README.md` updated.

### T3: screens (Sonnet builder, after T2)

1. **Sign-in:** the birth-year question before "Sign in with Google" when signing up (not on `/join` with a class code, which works as today). Refusal wording: "To use AbleMath under 13, join your class with the code your teacher gives you."
2. **Home (`/class`):** a free account sees "Classes I'm in" and, for adults, "Teach with AbleMath: start a free 30-day trial". During a trial, a quiet line with the days left; after it, the read-only notice and "Subscribe".
3. **Plans page** (`/plans`, also linked from About): the three tiers in plain words and their prices, and "Ask about a school license" (to support@ablemath.app).
4. **Co-teachers:** the aide choice goes from the People tab.
5. **Case managers:** "Ask to add a student" with a name search across the school, the requests for teachers and admins to approve (in the class's People tab and the admin page), and the case manager's own list of students, each opening the student's page across their classes.
6. **Admin page** (`/class/admin`): district → schools → teachers, classes and students, each opening the same pages teachers see (read-only unless the admin is also staff there), the admin-only access log, and making a co-teacher or case manager.
7. **Folders** in My boards: make, rename, move by menu (never drag only), delete; keyboard and switch reachable, 44 px targets.
8. **Moving a class into a school:** in the class's settings, for a teacher who is a member of a licensed school.
9. Key hints in `src/ui/hints.ts` for each new mode; the demo class shows the plans and an example caseload; the prototype if the design changes.
10. e2e specs in `e2e-class/` with made-up people: sign-up under and over 13, trial start and end, co-teacher refused on an individual space, a case manager's request and approval, an admin opening a student, folders, moving a class.

### T4: Stripe (Sonnet builder, after T2; switched off until the owner adds keys)

1. Checkout for Individual Educator (yearly and monthly prices from Stripe's dashboard, not in code), the customer portal (cancel, card, receipts), and the webhook (`/api/stripe/webhook`, signature checked with Stripe's own library) that writes and ends `licenses` rows with `source = 'stripe'`.
2. Refund of the unused part when a class move leaves the teacher with no classes of their own (Stripe's proration; the teacher confirms first).
3. Invoices for schools and districts stay by hand (the Licenses page) at first.
4. `docs/hosting.md`: the owner's steps (make the Stripe account after the LLC, the products and prices, the webhook, the secrets).
5. Tests with Stripe's test webhooks signed in the test, never the real service.

## 4. Done when

- A free account signs up (13 or older), joins a class, and sees nothing else of classes.
- A teacher starts a trial, makes a class, and after 30 days the class is read-only until they subscribe (by hand on the Licenses page until Stripe's keys exist).
- An Individual Educator can't add a co-teacher or case manager; a school can.
- A case manager asks for a student, a teacher approves, and the case manager sees the student in all their classes.
- A district admin sees every school's teachers, classes and students, opens a student's work, and the opening is in the admin-only log.
- Folders work in My boards for paid accounts.
- All of it on the preview, with made-up people, and the papers say it truthfully.
