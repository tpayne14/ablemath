**Draft, not reviewed by a lawyer. Not in force.**

# Data retention and deletion policy

We keep information only as long as it is needed to run AbleMath for the person or school it belongs to. This policy is published with the [privacy policy](privacy-policy.md). A school's signed [agreement](data-privacy-agreement.md) wins where stricter.

## Schedule

| What                                                                                      | Kept until                                                                                                                                                            | How it goes                                                            |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| A class, what was given to it, students' work, marks, answer keys, the class's access log | A teacher deletes it, or **August 31** after its school year (a class made from July 1 belongs to the next year)                                                      | Automatic daily run; teachers are warned in the app from August 1      |
| A student (name, supports, goals, codes, join record)                                     | A teacher deletes the student, or their last class is deleted                                                                                                         | With the student or class                                              |
| A student taken out of one class but still in another                                     | Their work in the old class stays until that class is deleted                                                                                                         |                                                                        |
| A student's goals and data                                                                | As long as the student                                                                                                                                                |                                                                        |
| What a class was given, taken back by the teacher                                         | Deleted then; goal data points already made from it stay, without the link                                                                                            |                                                                        |
| A teacher's own boards, assignments and pictures                                          | The teacher deletes them or their account, or one of the rows below. **Not** deleted each year                                                                        |                                                                        |
| A student's Google account (id, email, name), if only a student's (**planned**)           | Linked to no student record in any open class (class ended or deleted, or student removed), or the student deletes it                                                 | Daily run, or at once; the class's records stay with the class         |
| A school email a teacher added for a student (**planned**)                                | The student signs in (then it is only in the account), the teacher unlinks them, or the student is deleted                                                            | At once                                                                |
| Planned: the date someone was confirmed 13 or older, and the trial's start date           | As long as the account                                                                                                                                                | With the account                                                       |
| Planned: a case manager's caseload and requests                                           | Removed by an admin, a teacher of the student or the case manager, or the student deleted                                                                             | At once                                                                |
| Planned: the admin-only access log                                                        | **To be settled when built**                                                                                                                                          |                                                                        |
| Planned: Stripe customer and subscription ids                                             | As long as the teacher's or school's space                                                                                                                            |                                                                        |
| Ids of Stripe's payment messages (**built, switched off**)                                | 30 days                                                                                                                                                               | Daily run                                                              |
| A teacher's account (name, email, account number)                                         | The teacher deletes it, or it goes **unused for 2 years** (no sign-in and no use). Kept while they teach a class not yet deleted or are a school's only administrator | Daily run; a sign-in in the last 30 days keeps the account and says so |
| A member removed from a school                                                            | Their own boards and assignments in that school: **30 days** after removal (they can download the boards until then; coming back keeps them). Their account: as above | Daily run                                                              |
| A school's or teacher's space (memberships, boards, licenses, access log)                 | **1 year** after its license ends and its last class is deleted                                                                                                       | Daily run                                                              |
| Invitations (email address)                                                               | Accepted, withdrawn or expired (after 14 days)                                                                                                                        | Daily run                                                              |
| Sign-in sessions                                                                          | Staff 30 days, or 14 days unused; a student's own device until the class ends; shared device 8 hours                                                                  | Daily run                                                              |
| A started sign-in / a waiting request to join / a class code                              | 10 minutes / 30 minutes / up to 8 hours                                                                                                                               | Daily run                                                              |
| Card and personal code hashes                                                             | Replaced, cancelled, or the student deleted                                                                                                                           |                                                                        |
| Access log lines about a school (licenses, deletions, accounts, staff changes)            | As long as the school's space                                                                                                                                         |                                                                        |
| School records, licenses, approval confirmations                                          | As long as the school's or teacher's space                                                                                                                            |                                                                        |
| Server logs (no names or content)                                                         | A few days, per our host's plan                                                                                                                                       | By the host                                                            |
| Host's backup history                                                                     | **Up to 30 days** after deletion                                                                                                                                      | Expires by itself                                                      |
| Files a teacher downloads or prints                                                       | Out of our hands; the school's own rules apply                                                                                                                        |                                                                        |

## How deletion works

- Planned: unlinking a student's Google account keeps the student and their work; they can still use a card.
- Deleting a class or student removes its database records at once, in one step. Board contents and pictures are cleared right after; a daily run retries until done.
- A teacher can delete a student only if they teach every class the student is in, and a class only if they are its teacher or co-teacher. The app's school administrator can't delete student records by being an administrator; the School asks us, or the administrator adds a teacher to the class, which is logged.
- A school's written request to delete is completed within 30 days, and confirmed in writing.
- Backups: deleted data can be recovered for up to 30 days. We restore only to repair the service, and then delete again what had been deleted since.
- Devices: when a student signs out, this clears a student's copies, except work not yet sent. A shared device is also cleared once its 8 hours are up. A teacher's unsent changes stay. Other copies stay until the person signs out or clears the browser.

## Legal holds

If a law, court order or active dispute requires keeping something past these times, we keep only that, tell the school unless forbidden, and delete it when the duty ends.

## Requests

Requests to see, get a copy of or delete data: privacy@ablemath.app.

## Review

Reviewed every year, and whenever what we collect changes.
