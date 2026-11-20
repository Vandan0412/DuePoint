# DuePoint — Student Timetable & Task Manager

CST8326 Web Programming — Assignment 2 (Full-Stack Web Application)

DuePoint lets students import their college class timetable (`.rtf`), add assignments, labs,
quizzes and exams, see everything on a monthly calendar, search and filter their tasks,
and export everything as `.ics` (Google / Apple / Outlook), `.rtf` (Word / WordPad) or `.csv`.

**Tech:** Node.js, Express, MongoDB with Mongoose, Pug, and hand-written HTML, CSS and JavaScript (no front-end frameworks).

---

## Requirements

- **Node.js** 18 or newer (tested on Node 26)
- **MongoDB** server running locally on the default port `27017`
  (MongoDB Community Server, check with MongoDB Compass at `mongodb://127.0.0.1:27017`)

## Install & Run

Open a terminal in the folder that contains `server.js`, then run:

```bash
npm install
npm start
```

Then open **http://localhost:3000** in your browser.

No `.env` file or other configuration is needed. The app uses these defaults:

| Setting | Default |
|---|---|
| `PORT` | `3000` |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/student_calendar` |
| `SESSION_SECRET` | `dev-secret-change-me` |

You can override any of them with environment variables if needed.

For development with auto-restart: `npm run dev` (uses nodemon).

## Trying it out

1. Click **Sign up** and create an account (you also pick a security question for password recovery).
2. On the **Calendar** page (left sidebar), use **Timetable → Choose your timetable .rtf file**, pick your college
   timetable `.rtf`, and click **Import timetable**.
   Each course block becomes one weekly event between its Start Date and End Date;
   Lab → Lab, Theory → Lecture, Final Assessment → Final. Re-importing skips duplicates.
   Everything dated before the day you import is marked as completed (still shown, just ticked off).
3. Add an assignment with **Add an event**.
4. Use **Search / Type / Status / Show** to filter. The page reloads with the results.
5. Click any event (calendar pill or **Edit**) to edit it in the dialog.
   Tick the circle to mark it done without a page reload.
6. Under **Export all events as**, pick `.ics`, `.rtf` or `.csv` and click **Download export**.
7. Open **Courses** and click a course card to open that course's page: its tasks,
   next classes and its own mini calendar (click a day to list what's due).
8. Profile CRUD: **Create** = sign up, **Read** / **Update** = Profile page, **Delete** = "Delete account" on the Profile page.
9. On a course page, use **Grades** to enter the weight you achieved on each task, e.g. 8 / 10
   for an assignment worth 10%. The course total is always out of 100 (e.g. 32.5 / 100), and a
   course's weights can never add up to more than 100.
10. Open **Profile** to edit your details, change your password or change your security question.
11. Log out, then use **Forgot your password?** on the login page to reset it with your security question.

## Dependencies

| Package | Purpose |
|---|---|
| express | Web server and routing |
| mongoose | MongoDB models and queries |
| pug | Template engine |
| express-session | Login sessions (default in-memory store, so logging in again is needed after a server restart) |
| nodemon (dev only) | Auto-restart during development |

Password hashing uses Node's built-in `crypto` module (scrypt). The `.ics` export
generator is written by hand in `utils/icsHelper.js`; the `.rtf` reader/writer is in
`utils/rtfHelper.js` and the `.csv` writer in `utils/csvHelper.js`.

## Routes

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | Public | Landing page |
| GET/POST | `/register` | Public | Sign-up form / create account |
| GET/POST | `/login` | Public | Login form / log in |
| GET/POST | `/forgot-password` | Public | Forgot password, step 1: find account by username/email |
| GET/POST | `/forgot-password/verify` | Public | Step 2: answer security question + set new password |
| POST | `/logout` | Logged in | Log out |
| GET | `/dashboard` | Logged in | Home overview: stats, this week, upcoming/overdue tasks, today, courses |
| GET | `/calendar?month=&q=&type=&status=&when=` | Logged in | Month calendar + search/filter task list + timetable import/export |
| GET | `/courses` | Logged in | Grid of course cards (code, name, next task, progress) |
| GET | `/courses/:code` | Logged in | One course: its tasks, next classes and its own mini calendar |
| POST | `/courses/:code/delete` | Logged in | Delete a course: all of its classes, tasks and grades (Personal events are kept) |
| GET/POST | `/profile` | Logged in | View / edit name, program, username, email |
| POST | `/profile/password` | Logged in | Change password (needs current password) |
| POST | `/profile/security` | Logged in | Change security question & answer (needs current password) |
| POST | `/profile/delete` | Logged in | Delete the account and all of its events (needs password) |
| POST | `/events` | Logged in | Create event |
| POST | `/events/:id/update` | Logged in | Update event |
| POST | `/events/:id/toggle` | Logged in | Toggle completed (no-JS fallback) |
| POST | `/events/:id/delete` | Logged in | Delete event |
| POST | `/events/:id/grade` | Logged in | Save or clear a task's grade as weight achieved / weight (e.g. 8 / 10) — also marks it done |
| GET | `/api/events/:id` | Logged in | **JSON**: one event |
| PATCH | `/api/events/:id` | Logged in | **JSON body** `{ "completed": true }` → JSON |
| POST | `/ics/import` | Logged in | **JSON body** `{ "fileName": "...", "fileText": "..." }` (.rtf only) → JSON `{ success, imported, skipped }` |
| POST | `/ics/clear` | Logged in | Remove all imported events |
| GET | `/ics/export?format=ics|rtf|csv` | Logged in | Download `duepoint-schedule.<format>` |

## Classes, tasks and courses

- **Class**: a Lecture, or a Lab imported from your timetable (weekly sessions, never "due").
- **Task**: everything else. Task types: Lab, Assignment, Quiz, Midterm, Final, Practical-Midterm,
  Practical-Final, Personal.
- **Course**: all non-Personal events with the same course code. Spaces are ignored, so
  `CST 8326` and `CST8326` are the same course. Personal events never create a course.

## Project structure

```text
server.js              Express setup, sessions, route mounting
config/db.js           MongoDB connection
models/                User.js, Event.js (Mongoose schemas)
middleware/            auth.js (requireAuth), flash.js (one-time messages),
                       courseColors.js (gives every course its own colour)
routes/                authRoutes, calendarRoutes, courseRoutes, profileRoutes, apiRoutes, icsRoutes
utils/                 password.js, validators.js, calendarHelper.js (dates), courseHelper.js
                       (class/task/course rules), icsHelper.js, rtfHelper.js, csvHelper.js
views/                 Pug templates: layout, index, login, register, forgot-password, reset-password,
                       dashboard, calendar, courses, course, profile, error;
                       mixins/ (formField, events) and partials/ (eventDialog)
public/css/style.css   Responsive styles (mobile < 768px, desktop ≥ 768px). Colour system: slate
                       neutrals, indigo brand, status colours, and 9 course colours (.cc-0…8)
public/js/             validation, navMenu, filters, eventModal, taskToggle,
                       confirmDelete, icsImport, passwordStrength, miniCalendar
```
