/**
 * utils/courseHelper.js
 * Rules for what counts as a class, a task and a course.
 *
 *   Class  = a Lecture, or a Lab that came from an imported timetable
 *            (those are weekly lab sessions, not deadlines).
 *   Task   = everything else (assignments, quizzes, exams, manual labs, personal).
 *   Course = all non-Personal events that share a course code.
 *            Personal events and events without a course code never form a course.
 */

const IMPORTED_SOURCES = ['ICS', 'RTF'];

function isClass(event) {
  return event.type === 'Lecture' || (event.type === 'Lab' && IMPORTED_SOURCES.includes(event.source));
}

function isTask(event) {
  return !isClass(event);
}

const EXAM_TYPES = ['Midterm', 'Final', 'Practical-Midterm', 'Practical-Final'];

// How an event is drawn inside its course colour: soft (class), solid (task) or dark (exam)
function eventTone(event) {
  if (isClass(event)) return 'tone-class';
  return EXAM_TYPES.includes(event.type) ? 'tone-exam' : 'tone-task';
}

// The same rule as isTask(), written as a MongoDB filter for counting queries
const TASK_QUERY = {
  $nor: [{ type: 'Lecture' }, { type: 'Lab', source: { $in: IMPORTED_SOURCES } }]
};

// "cst 8326" and "CST8326" are the same course
function normalizeCode(code) {
  return String(code || '').replace(/\s+/g, '').toUpperCase() || 'GENERAL';
}

// Imported timetable classes are titled with the course name ("Web Programming")
function courseName(events) {
  const imported = events.find((event) => IMPORTED_SOURCES.includes(event.source));
  return imported ? imported.title : '';
}

// Export title, e.g. "[Assignment] CST8326 - Assignment 2" (used by the .ics and .csv files)
function eventSummary(event) {
  const course = event.courseCode && event.courseCode !== 'GENERAL' ? `${event.courseCode} - ` : '';
  return `[${event.type}] ${course}${event.title}`;
}

const round1 = (number) => Math.round(number * 10) / 10;

// A task is graded once it has "weight achieved", e.g. 8 / 10
function isGraded(event) {
  return event.gradeAchieved != null && event.gradeWeight > 0;
}

// How well the task went, as a percent (8 / 10 -> 80)
function gradePercent(event) {
  return (event.gradeAchieved / event.gradeWeight) * 100;
}

/**
 * A course is graded out of 100: each task is worth part of it (its weight).
 *   earned       = weight achieved so far, out of 100 (e.g. 30)
 *   weightGraded = how much of the 100 has been graded so far (e.g. 40)
 * Returns null when nothing is graded yet.
 */
function courseGrade(tasks) {
  const graded = tasks.filter(isGraded);
  if (graded.length === 0) return null;

  return {
    earned: round1(graded.reduce((sum, event) => sum + event.gradeAchieved, 0)),
    weightGraded: round1(graded.reduce((sum, event) => sum + event.gradeWeight, 0))
  };
}

/**
 * Groups events into courses. Returns course summaries, overdue courses first,
 * then by the soonest upcoming task.
 */
function summarizeCourses(events, today) {
  const byCode = new Map();
  for (const event of events) {
    const code = normalizeCode(event.courseCode);
    if (event.type === 'Personal' || code === 'GENERAL') continue;
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(event);
  }

  const courses = [...byCode].map(([code, courseEvents]) => {
    courseEvents.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));

    const tasks = courseEvents.filter(isTask);
    const open = tasks.filter((event) => !event.completed);
    const done = tasks.filter((event) => event.completed);

    return {
      code,
      name: courseName(courseEvents),
      url: `/courses/${encodeURIComponent(code)}`,
      tasks,
      upcoming: open.filter((event) => event.date >= today),
      overdue: open.filter((event) => event.date < today),
      done,
      classCount: courseEvents.length - tasks.length,
      upcomingClasses: courseEvents.filter((event) => isClass(event) && event.date >= today).slice(0, 5),
      progress: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
      grade: courseGrade(tasks),
      // Small objects for the browser-side mini calendar (miniCalendar.js)
      calendarEvents: courseEvents.map((event) => ({
        id: String(event._id),
        title: event.title,
        type: event.type,
        date: event.date,
        time: event.time || '',
        completed: Boolean(event.completed),
        isTask: isTask(event),
        tone: eventTone(event)
      }))
    };
  });

  const sortKey = (course) => (course.overdue.length ? '0000' : (course.upcoming[0] || { date: '9999' }).date);
  return courses.sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.code.localeCompare(b.code));
}

module.exports = {
  IMPORTED_SOURCES, isTask, eventTone, TASK_QUERY, normalizeCode, eventSummary,
  summarizeCourses, isGraded, gradePercent
};
