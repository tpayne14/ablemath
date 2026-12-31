# AbleMath: information for school review

Draft, 26 December 2026. No lawyer has checked it. It is for a school or district administrator deciding whether to approve a pilot of AbleMath with classes.

AbleMath classes are not yet in use with real students. Before a pilot, the school has to approve it.

## What AbleMath does

AbleMath is a math whiteboard that runs in a web browser. It has two parts.

- The board on its own needs no account. What is made on it is saved in the browser on that device and is not sent to our server.
- Classes are the paid part. Teachers give assignments, see students' class work while they work, mark it, keep goals and make progress reports. Class work is sent to our server and stored there.

Teachers sign in with a Google account. Today, students have no account, email address or password. They join a class with a card that has a QR code, a personal code, or a class code after which a teacher lets them in.

Planned, not built yet: students will also be able to sign in with their school Google account and see every class they are in. Cards and codes will stay. The section called Planned student accounts says what that changes.

## What is stored about students

A display name, chosen by the teacher or typed by the student, is the only thing that identifies a student. Today there is no field for a student's email address. There is none for a birthday, home address, photo, voice recording or location, and none for a diagnosis. Text that someone types, writes or adds as a picture is stored as it is, so it holds whatever they put in it.

- Student record: the display name and the school or teacher space it belongs to.
- Class list: which classes the student is in, and when they were added or removed.
- Ways to join: a scrambled form (a hash) of the card secret and of the personal code, when a card was made and used, and when the student last joined and which way. A name typed while waiting to be let in with a class code is also stored.
- Notice: which wording about what teachers can see the student confirmed, and when.
- Sign-in: a hash of the sign-in token, when it ends and whether the device is shared.
- Given work: the order of questions and numbers for this student, questions left out, when it was opened, handed in and returned, extra time, and the computer's check of the answers.
- Answers and hand-ins: every answer sent, when, and whether a teacher or co-teacher entered it.
- The work board: everything drawn, typed or added on it, with pictures. The history of changes is kept with their times and who made them, so a teacher can replay the work. Teachers' marks and help on the board are stored beside it.
- Marks: done or not, points and comments, with who gave them and when.
- Supports set by a teacher: extra time, hints, calculator and fewer questions. No reason is recorded.
- Goals: the goal in words, how it is measured, the starting point, the target and its date, and notes.
- Goal data: each data point's date, value, any note, and who recorded it, and which questions are linked to a goal.
- Case manager links: which adult is linked to the student.
- Live lessons: when the class was paused, the pause's message, which tools are on, what is being shown and the quick question are stored. Who is online or asking for help is not saved to storage, and answers to the quick question are held in memory only.

## Planned student accounts

This is decided but not built.

- A student who signs in with their school Google account will have their school email address and their Google account's name and number stored, and nothing else from Google. No password, birthday, photo, voice or location.
- A student account needs no invitation. It is made only when the student joins a class with a class code and a teacher lets them in, or because a teacher added their school email to a class.
- The class's staff will see the student's school email, to tell students apart and to add them. Classmates will not. The name shown in the class is the one the teacher chooses.
- A teacher can unlink a student's Google account. The student keeps their work and can still use a card.
- An account that is only a student's will be deleted by the daily run once it is linked to no student in any open class. The student can also delete it. The class's records stay with the class and go on the schedule below.
- Students younger than 13 would sign in only with accounts the school manages, with the school's authorization. A lawyer has not looked at this yet, and the pilot is 13 and over.

## Planned account tiers, admins and case managers

This is decided but not built. What the other sections say is how AbleMath works today.

- There will be three tiers. Free: the whiteboard, and being a student in classes. Individual Educator: one teacher paying for themself, $60 a year or $7 a month, with a 30-day free trial without a card. School and District licenses: per teacher per year, about $40, with case managers and admins free.
- Only a school or district license has co-teachers, case managers and admins. The aide role goes: there is one role, co-teacher, with the same rights in the class as the teacher.
- A school admin will see every teacher, class and student of the school, and every student's work, supports, goals and reports. A district admin will see the same across the district's schools. Each time an admin opens one, it is written in a log that only admins can read. Teachers do not see that log. The school or district decides who has a legitimate educational interest.
- A case manager will ask for a student by name. An admin, or any of the student's teachers or co-teachers, approves or declines. The case manager then sees all of that student's data, in every class the student is in within the license. An admin, a teacher of the student or the case manager can end it.
- A teacher paying alone can later move each class into the school's license. The school then owns those records.
- Anyone with a Google account will be able to sign up after being asked their birth year. The year is not stored, only the date the person was confirmed as 13 or older. Someone under 13 gets an account only through a class, where the school consents.
- Card payments will go through Stripe, and no student data is sent to it. Schools and districts can also pay by invoice.

## What is stored about teachers and other staff

- Account: name, email address and the number Google uses for the account.
- School membership, class roles and whether the person is an administrator.
- Invitations: the invited email address, who invited and when.
- A teacher's confirmation that the school or district approved AbleMath, with the date and wording.
- Sign-in sessions, stored as a hash.
- The teacher's own boards, pictures, assignments, answer keys and links for sharing an assignment.
- School name, license dates and a note about the license.
- An access log, described below.

## How long it is kept

- A class is deleted on 31 August at the end of the school year it was made in. A class made from 1 July on counts for the coming school year. The daily run that deletes it may finish a day later.
- With the class go its given work, students' work boards and their history, answers, marks and pictures. A student who is in no other class is deleted too, with their supports and goals. A student who is also in a later class is kept, with their goals.
- Teachers see warnings in AbleMath from 1 August, and a stronger one from 24 August. No email is sent. There is no archive, so a teacher downloads what must be kept.
- A teacher's own boards and assignments, staff accounts, school records and licenses are not deleted on 31 August. A daily run deletes them as follows.
- A staff account that has not been used for 2 years is deleted, with its own boards and assignments. It is kept while it teaches a class not yet deleted, or is the only administrator of a school. A sign-in in the last 30 days before that day keeps the account and says so.
- A staff member removed from a school has 30 days to download the boards they made for themself in that school. Then those boards and assignments are deleted. Coming back within 30 days keeps them.
- A school's or teacher's space is deleted one year after its license ends and its last class is deleted, with its memberships, boards, license records and access log.
- An invitation, with the invited email address, is deleted by the daily run once it has been accepted, withdrawn or has expired.
- A teacher or other staff member stays signed in for at most 30 days, or 8 hours on a shared computer. A staff sign-in also ends after 14 days in which nothing used it (measured to within an hour). A page left open that keeps checking for changes counts as use. A student stays signed in on their own device until their classes end, or 8 hours on a shared device.
- A class code closes after 8 hours. A request to join lasts 30 minutes. A sign-in in progress lasts 10 minutes. An invitation can be used for 14 days. A daily run removes expired and unused sessions, sign-ins, join requests and class codes.
- The access log is kept as long as the school's space. Lines about a deleted class or student are removed with it, and a line saying that something was deleted stays, without the name or id of what was deleted.
- Deleted data may stay recoverable in the hosting company's database backups for up to 30 days.
- Server logs: our server writes the kind of request, the general address pattern, the result and the time taken. It does not write names, codes, cookies or content. Internet addresses (IP addresses) are not stored by AbleMath. They are given to Cloudflare to limit repeated sign-in and join attempts, and Cloudflare sees them as the host.

## Who can read it

The server enforces these rules on every request for class or student records.

- Students: their own class work, the marks when the teacher releases them, and the teacher's help. A teacher can show one student's work to the class during a lesson. It is shown without the student's name.
- Teachers and co-teachers of the class: the class list, work, supports, goals and the class's access log. They can change the class and delete students.
- Aides of the class: the class list, work, supports and goals. They can run live lessons, help on a student's board and add goal data. They cannot change goals, the class or who is in it.
- Case managers: the students linked to them, including their work, supports and goals. They can set, change and delete those goals and add goal data.
- School administrators: they add and remove teachers, see the license, and read the school's access log. They can list the school's classes with each one's teachers and co-teachers, and add a teacher or co-teacher to a class or take staff off it, so that a class whose teacher has left can be taken over. An administrator can add themself, and then sees what any teacher of that class sees. They can add a teacher even after the license has ended, so that records can be downloaded. Every such change is written to the access log, which the class's teachers also read. By being an administrator alone they cannot see students, work, marks or goals. The log does not name students to them.
- Other schools and other students: nothing.
- The server and its operator: the server can read everything it stores. The data is encrypted while it travels, and Cloudflare states that it encrypts it where it is stored. It is not end-to-end encrypted. Whoever runs AbleMath has access to the hosting account and so can technically read stored content.
- Looks by the operator: AbleMath's rule is to look at stored records only to fix a reported problem, carry out a school's request, keep the service secure or because the law requires it. The operator has a tool for this. Before it shows anything, it writes a line with the reason in the school's access log, and the operator then tells the school. The tool covers the database only, not what is on boards or in pictures. Nothing can technically stop the operator from reading the database, boards or pictures without the tool, and then no line is written.

The access log records when a teacher, co-teacher or case manager opens a student's work or goals (at most once an hour for the same person and student), downloads a class or one student's record, makes a goals report or file, or deletes something. It also records each time a school administrator adds or removes a class's staff, license changes, account deletions and the operator's looks made with the tool. It does not record viewing class lists, the table of marks or a student's supports.

## Where it is stored

Data is stored with Cloudflare. AbleMath's code asks Cloudflare to keep the live boards and class rooms and the pictures in its United States jurisdiction. The database gets the same setting when it is created, and the database for real use has not been created yet. This setting is about where data is stored. Requests travel through Cloudflare's worldwide network, and AbleMath does not limit where they are processed on the way.

## Vendors

- Cloudflare: hosts the site and the server and stores the data. It receives everything described above.
- Google: today, teacher and staff sign-in only. AbleMath asks only for Google's basic sign-in details, and keeps the person's account number, email address and name. Students do not sign in with Google yet. It is planned, with the same basic details.
- The maker of the web browser, for two features a person can use, on a student's work board too. Voice input uses the browser's speech recognition. Chrome and Edge send what is said to Google or Microsoft, and Safari may send it to Apple. It listens only when someone uses the microphone button or its keyboard shortcut. Reading aloud uses the browser's voices. By default AbleMath uses only a voice on the device, so the words being read are not sent anywhere. In Chrome and Edge a person can choose an online voice in Settings, which sends the words being read to Google or Microsoft.
- GitHub holds the public source code and runs the automated tests. It is not sent student data.

AbleMath sends no email and takes no payments inside the app.

## Security

- Access rules are checked by the server and tested, including tests that try random requests to cross from one school or student to another.
- Sign-in cookies cannot be read by scripts on the page and are not sent by other sites. The server stores only a hash of each sign-in token.
- Requests that change something are refused unless they come from AbleMath's own site.
- Sign-in and joining attempts are rate limited.
- On a shared device, signing out clears that student's class data from the device. Work not yet sent is kept until it can be sent.
- The site loads scripts only from itself, with a content security policy and, in browsers that support it, Trusted Types.
- There are no third-party scripts, ads, analytics or tracking in AbleMath.
- AbleMath has no AI features that read student work and sends student data to no AI service of its own. The browser features listed under Vendors are the browser maker's, not AbleMath's.
- Passwords are not used. AbleMath uses no encryption it made itself.

Not yet done:

- No outside security test (penetration test) has been done. One is planned if a school or district asks.
- Our own check against the OWASP Application Security Verification Standard (ASVS 5.0, level 2) is written down; it is not an independent audit, and its open items are listed for the owner.
- A written incident plan, with how fast a school is told of a breach, a privacy policy, terms and a data privacy agreement are drafts waiting for a lawyer, not yet in force.
- End-to-end encryption is designed but not built.

## Accessibility

The design rules require controls at least 44 pixels in size and 8 pixels apart, no text under 14 pixels, color never being the only cue, and keyboard use. AbleMath has read aloud, voice input, switch scanning, dwell clicking, light, dark and high-contrast themes, larger text and buttons, a list view of the board for screen readers and an easy-to-read font.

Automated tests check text contrast in every theme. Browser tests run an accessibility checker on screens of the app, check for overlapping or cut-off content at several window and text sizes, and use the keyboard alone.

There has been no outside accessibility audit, and there is no accessibility conformance report (VPAT).

## Rights of students and parents

There is no sign-in for parents, and no button for a student or parent to download or delete their data. A parent or student asks the teacher or school, who can do the following.

- See: a teacher sees the student's work, supports and goals, and can print or export a goals report. A student sees their own work and, when released, the marks.
- Download: a teacher can download a class as one file with the class list, marks, each student's given work with answers, and goals reports. A teacher or co-teacher can also download one student's record: a zip with that student's work from the class (board pictures, answers and marks), their supports, and their goals and reports. Neither file includes every stored item, for example the change-by-change history.
- Correct: a teacher can rename a student and change goals and goal data.
- Delete: a teacher of all the student's classes can delete the student. This removes their card and code, class work, supports, goals and reports. Backups may keep it for up to 30 days.
- A teacher can delete their own account when no class would be left without a teacher and no school without an administrator.

## Contact

Contact for questions about this document: support@ablemath.app.

Privacy questions and requests about data: privacy@ablemath.app.

To report a security problem, write to security@ablemath.app, or use private vulnerability reporting on the project's GitHub page, github.com/tpayne14/ablemath, under the Security tab.
