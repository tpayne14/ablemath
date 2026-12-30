# Student accounts: plan (Phase 3, step SA)

**Written:** 30 December 2026, by the Opus planner, from the owner's decisions of the same day. Built by Sonnet subagents in the steps below. Status is kept in [`phase3-handoff.md`](pm/phase3-handoff.md) and on the [board](pm/board.md).

## 1. What the owner decided (30 December 2026)

- **Students sign in with their school Google account**, as in Google Classroom, and see every class they are in.
- **One home page for every account:** "Classes I teach" and "Classes I'm in". Any signed-in account can be in a class as a student, a teacher's too (for training, or to try the student side), but never in a class they teach.
- This reopens the decision "No student accounts with email or passwords" (roadmap, Security and privacy appendix): a student who signs in with Google now has their **school email address and their Google account's name and id** stored. Still no passwords, and still nothing else (no birthday, photo, voice, location).

The planner's defaults, which the owner can change (none is a one-way door):

- **Cards and codes stay**, for students without a Google account, young students and shared devices. Nothing already built is removed. A student can have both: their card and their account reach the same student record.
- **A student account needs no invitation.** The pilot's "invited people only" rule is about staff. A student account is made only by joining a class: with the class's code (the teacher still lets them in) or because a teacher added their school email to the class. A Google account that does neither gets the existing "not invited" page.
- **The teacher sees the student's school email** in the Students tab, to tell students apart and to add them. The display name the teacher sees and others see is still the one the teacher chooses; it starts as the Google first name and last initial ("Maya R.").
- **An account that is only a student's is deleted** by the daily run once it is linked to no student record in any open class (the student's last class has ended or been deleted, or they were removed). A student can also delete it themself from "Your account".

## 2. How it fits what is built

Today a student is a row in `students` (one per organization, with a `display_name`), enrolled in classes (`enrollments`), and signed in with a **student session** (`sessions.kind = 'student'`, `student_id`) made by a card, a personal code or a class code. Every student route reads the student from that session. Staff have **user** accounts (`users`, Google), signed in with a staff session.

The design keeps both untouched and adds a link between them:

- **`student_links`**: a student row may be linked to one user account; a user has at most one linked student row in each organization (so one person is one student across a school's classes, as `students/matches` already intends).
- **Acting as a student:** a request made with a **user** session and the header `X-AbleMath-Student: <studentId>` (or `?student=<studentId>` on a socket's URL, which can't carry headers) is served as that student, if and only if that student row is linked to the user and has an open class (`hasOpenClass`). The server resolves this in one place, where the session becomes the actor (`server/src/sessions.ts` and `server/src/http.ts`), so **every existing student route works unchanged**, and the access rules (`server/src/access/rules.ts`) see an ordinary student actor. Without the header the request is the user's own, as now. A header naming a student not linked to the user gets 404, as every refusal does.
- Nothing a teacher does with a class changes: the student record, its work, supports, goals and marks are the same rows whichever way the student signs in.

## 3. The steps

### SA1: server (Sonnet builder)

1. **Migration `0019_student_links.sql`** (append-only; the access log rebuild pattern only if the log's action list changes, as in 0012, 0014, 0016 and 0017, keeping every row and the column order, with `logMigration.test.ts` updated):
   - `student_links (student_id TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE, organization_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, linked_at INTEGER NOT NULL, UNIQUE (user_id, organization_id), FOREIGN KEY (student_id, organization_id) REFERENCES students (id, organization_id) ON DELETE CASCADE) STRICT`, with an index on `user_id`.
   - `student_emails (student_id TEXT PRIMARY KEY …students ON DELETE CASCADE, organization_id TEXT NOT NULL, email TEXT NOT NULL CHECK (email = lower(email) AND length BETWEEN 3 AND 320), added_by TEXT REFERENCES users(id) ON DELETE SET NULL, added_at INTEGER NOT NULL, UNIQUE (organization_id, email))`: a school email a teacher added for a student not yet linked. Deleted when the link is made (the email then lives only in `users`).
   - The `sign_ins` row (the sign-in flow's table) gets the join code a sign-in started from, if any, so a student account can be made at the end of it (see 2).
2. **Making a student account** (`server/src/auth/accounts.ts`): a verified Google address with no account and no invitation may make an account **only** if (a) a `student_emails` row has that address (any organization), or (b) the sign-in started on `/join` with a class code that is open now (the class's code is live, the class is open, its space has a live license). The new user has no organization membership: it is only a student. In case (a), the link is made in the same batch (one transaction, like invitations), and the `student_emails` row is deleted. Staff invitations work as now; an invited address that is also in `student_emails` gets both.
3. **Joining a class while signed in** (`POST /api/join/class` with a user session): the existing waiting room, with the request tied to the user. When the teacher lets them in: if the user already has a linked student row in that organization, that row is enrolled; otherwise a new student row is made with the display name "First L." from the account's name (the teacher can rename it), linked and enrolled. Refused (404) for anyone who is staff of that class. A user may also be enrolled by a teacher adding their email (below) without any waiting room.
4. **Adding students by school email** (teacher, `class.change`): `POST /api/classes/:classId/students` takes, besides names, optional emails per student. For an email that already belongs to a user, the student row is linked to that user right away (reusing their existing linked row in this organization if any); otherwise a `student_emails` row is written. `GET` of the class's students includes `email` (from the link's user, else from `student_emails`) and `signsIn: "google" | null`, for staff of the class only. `DELETE /api/students/:studentId/link` (teacher, `class.change` in one of the student's classes) unlinks and deletes any `student_emails` row; the student keeps their record and can still use a card. Changing the email is unlink then add.
5. **Acting as a student** (section 2): the header and socket parameter, resolved where the session becomes the actor; a property test in `server/test/access/` that a user can act as exactly the student rows linked to them, never another, never with no open class, and never as staff. Every live-room socket that a student session can open, a linked user can open with `?student=`.
6. **`GET /api/auth/me`** adds `studentIn: [{ studentId, organization: { id, name }, classes: [{ id, name }] }]` (open classes only). `/api/student/me` works as now with the header.
7. **Licenses:** joining is refused without a live license, as now. A student account is not a member of the space, so it never counts toward or needs a license of its own.
8. **The access log:** "Linked a student's Google account", "Unlinked …", "Added a school email for …", with who and when, in the class's log (`ACTION_LABELS` in the screens' words too).
9. **Deleting** (`server/src/retention.ts`, the daily run): a user with no organization membership (current or removed within 30 days), no linked student row with an open class, no pending invitation, and no session used in the last day, is deleted, with their sessions; the student rows stay with the class (they belong to the class's records) and lose the link through the cascade. `DELETE /api/account` for a student-only account works as for staff and never deletes student rows.
10. **Rate limits:** joining while signed in uses `CLASS_JOIN_LIMIT` as joining with a code does.
11. **Tests:** server tests for every route and refusal above (404s), the account-making rules (a, b and neither), the cascade on class deletion, retention, and `licenses.test.ts` listing the new changing routes as refused without a license. Run the server suite and lint, format and typecheck.
12. `shared/` types for everything the screens read (`MeBody.studentIn`, the student list's `email` and `signsIn`).

### SA2: screens (Sonnet builder, after SA1 is merged)

1. **The home page `/class`**: two lists, **Classes I teach** (as now, with New class, for staff) and **Classes I'm in** (from `studentIn`, each class's name and its school). An account that only studies sees only "Classes I'm in", and no New class. Both empty: a sentence saying how to join (a class code from your teacher, on `/join`).
2. **Opening a class I'm in** shows that student's home and work as a student session does today, with every request carrying `X-AbleMath-Student` (one place: the class app's fetch wrapper in `src/class/logic/api.ts`, and the socket URL). The student id chosen is kept in the tab's memory and the URL (`/class/as/:studentId/…` or a query), never in storage that outlives the tab. A "Back to my classes" link returns to the home page.
3. **`/join`**: a **Sign in with Google** button beside the card and the code. Signed in, the page asks for the class code and then waits to be let in, as it does now; the teacher's waiting list shows the name and the email.
4. **The teacher's Students tab**: each student shows "Signs in with Google" and the email (to staff only), or nothing. **Add students** gets an optional "School email" for each name (a second field per line, or "Name, email" lines: the builder picks the simpler to use with a switch and voice, and says which). A student's **⋯** menu gets **Unlink Google account**, with a confirmation that says they can still use a card.
5. **Your account** for a student-only account: their name, email, the classes they're in, and Delete my account (with what it deletes and what stays with their teachers).
6. Key hints in `src/ui/hints.ts` for every new screen or mode (`hints.test.ts` fails without them). Design rules: tokens, 44 px targets 8 px apart, nothing under 14 px, color never the only cue.
7. **Tests:** unit tests for the API wrapper and the lists; class e2e specs (`e2e-class/`, with the bench and `PW_CLASS_PORT`): a teacher adds a student by email, the student signs in (the bench's test sign-in) and sees the class under Classes I'm in, does an assignment; a teacher who is also a student in another class sees both lists; unlink; `checkScreen` in every theme and at the largest sizes, on a phone width too. The demo (`src/class/logic/demo/`) shows a "Classes I'm in" example.

### SA3: papers (Sonnet builder, alongside SA1)

1. `docs/roadmap.md`: the Decisions row (30 December 2026), the Security and privacy appendix (the "No student accounts" bullet, the data table: student school email and Google name, only for students who sign in with Google), item 3.1's text, status lines and "Last updated".
2. `docs/security-design.md`, section 0 (what is stored, who sees it, how it is deleted), and a note that the end-to-end design (sections 1 on) assumed no student email and must be revisited before that review.
3. `docs/legal/` drafts (privacy policy, data privacy agreement, retention policy) and the lawyer questions in its README: a student's school email and Google account id; students under 13 sign in only with school-managed accounts under the school's authorization (a question for the lawyer, COPPA and the school's consent); Google as a sign-in provider for students.
4. `docs/admin-review.md` and the in-app page `/class/about-for-schools` (from the same Markdown), `docs/asvs-check.md` if a line changes, `docs/hosting.md` (Google's Audience page: while the app's publishing status is **Testing**, each student's Google account must be added as a test user; publishing it needs Google's brand check, not a security review, for these three basic scopes), and the teacher page `docs/roadmap-teachers.html` with its "Last updated" dates.
5. The board and `phase3-handoff.md`.

## 4. Done when

The three steps are merged into `redesign`, every check passes (lint, format, typecheck, unit, build, free-app e2e, class e2e, offline e2e), CI is green and has deployed to the preview, and the owner can sign in as a made-up student's Google test account and see their class.
