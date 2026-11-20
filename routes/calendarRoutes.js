/**
 * routes/calendarRoutes.js
 * Private pages: the dashboard (overview), the calendar (month grid + task list +
 * search/filter) and the form-based Create / Update / Delete routes for events.
 *
 * Every query includes userId so users can only ever touch their own events.
 */
const express = require('express');
const Event = require('../models/Event');
const { EVENT_TYPES } = require('../models/Event');
const { requireAuth } = require('../middleware/auth');
const { validateEvent, validateGrade } = require('../utils/validators');
const {
  parseMonthParam, buildMonthGrid, todayString, addDays, formatDisplayDate
} = require('../utils/calendarHelper');
const {
  isTask, TASK_QUERY, normalizeCode, summarizeCourses
} = require('../utils/courseHelper');

const router = express.Router();

// Escapes user text so it can be used safely inside a RegExp
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Only allow redirects back to our own pages (never to an outside site)
function safeReturnUrl(returnTo) {
  const ownPage = /^\/(dashboard|calendar|courses(\/[A-Za-z0-9%_.-]+)?)(\?\S*)?$/;
  return typeof returnTo === 'string' && ownPage.test(returnTo) ? returnTo : '/dashboard';
}

// Sends the user back to the page the form came from, with an optional one-time message
function goBack(req, res, type, text) {
  if (text) req.session.flash = { type, text };
  res.redirect(safeReturnUrl(req.body.returnTo));
}

// Picks only the editable fields from a form body
function eventFieldsFromBody(body) {
  return {
    title: (body.title || '').trim(),
    courseCode: normalizeCode(body.courseCode),
    type: body.type,
    date: (body.date || '').trim(),
    time: (body.time || '').trim(),
    location: (body.location || '').trim(),
    description: (body.description || '').trim()
  };
}

// Reads the search/filter query string, keeping only valid values
function readFilters(query) {
  return {
    q: typeof query.q === 'string' ? query.q.trim() : '',
    type: EVENT_TYPES.includes(query.type) ? query.type : '',
    status: ['pending', 'completed'].includes(query.status) ? query.status : '',
    when: ['upcoming', 'past', 'all'].includes(query.when) ? query.when : 'upcoming'
  };
}

// Turns the filters into a MongoDB query
function buildFilter(userId, filters) {
  const filter = { userId };
  if (filters.q) {
    const pattern = new RegExp(escapeRegex(filters.q), 'i');
    filter.$or = [{ title: pattern }, { courseCode: pattern }];
  }
  if (filters.type) filter.type = filters.type;
  if (filters.status) filter.completed = filters.status === 'completed';
  return filter;
}

// All routes in this file require login
router.use(['/dashboard', '/calendar', '/events'], requireAuth);

// ----- GET /dashboard : home overview (this week, tasks, today, courses) -----
router.get('/dashboard', async (req, res) => {
  const today = todayString();
  const weekEnd = addDays(today, 6);

  const events = await Event.find({ userId: req.session.userId }).sort({ date: 1, time: 1 }).lean();

  const tasks = events.filter(isTask);
  const open = tasks.filter((event) => !event.completed);
  const upcoming = open.filter((event) => event.date >= today);
  const overdue = open.filter((event) => event.date < today);

  // "This week" strip: today + the next 6 days
  const weekDays = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const date = addDays(today, offset);
    const dayEvents = events.filter((event) => event.date === date);
    return {
      date,
      label: offset === 0 ? 'Today' : formatDisplayDate(date).split(',')[0],
      dayNumber: Number(date.slice(8)),
      isToday: offset === 0,
      tasks: dayEvents.filter(isTask),
      classCount: dayEvents.filter((event) => !isTask(event)).length
    };
  });

  const courses = summarizeCourses(events, today);

  res.render('dashboard', {
    title: 'Dashboard',
    today,
    soonDate: addDays(today, 2),
    returnTo: '/dashboard',
    weekDays,
    upcoming: upcoming.slice(0, 8),
    overdue: overdue.reverse().slice(0, 5),
    todayEvents: events.filter((event) => event.date === today),
    courses,
    stats: {
      open: open.length,
      dueThisWeek: upcoming.filter((event) => event.date <= weekEnd).length,
      overdue: overdue.length,
      courses: courses.length,
      progress: tasks.length ? Math.round(((tasks.length - open.length) / tasks.length) * 100) : 0
    }
  });
});

// ----- GET /calendar : month grid + filtered task list -----
router.get('/calendar', async (req, res) => {
  const userId = req.session.userId;
  const filters = readFilters(req.query); // sent back to the form so it stays filled in
  const hasActiveFilter = Boolean(filters.q || filters.type || filters.status || filters.when !== 'upcoming');
  const baseFilter = buildFilter(userId, filters);
  const today = todayString();

  // Calendar: events in the visible month (same search/type/status filters applied)
  const { year, monthIndex } = parseMonthParam(req.query.month);
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthEvents = await Event.find({ ...baseFilter, date: { $gte: `${monthPrefix}-01`, $lte: `${monthPrefix}-31` } })
    .sort({ date: 1, time: 1 })
    .lean();

  // Task list: filtered by the "when" option too
  const listFilter = { ...baseFilter };
  if (filters.when === 'upcoming') listFilter.date = { $gte: today };
  if (filters.when === 'past') listFilter.date = { $lt: today };
  const sortDirection = filters.when === 'past' ? -1 : 1;
  const events = await Event.find(listFilter)
    .sort({ date: sortDirection, time: sortDirection })
    .limit(200)
    .lean();

  // Quick stats (classes are not tasks, so they never count as open or overdue)
  const openTasks = { userId, completed: false, ...TASK_QUERY };
  const [totalCount, openCount, overdueCount] = await Promise.all([
    Event.countDocuments({ userId }),
    Event.countDocuments(openTasks),
    Event.countDocuments({ ...openTasks, date: { $lt: today } })
  ]);

  res.render('calendar', {
    title: 'Calendar',
    calendar: buildMonthGrid(year, monthIndex, monthEvents),
    events,
    filters,
    hasActiveFilter,
    stats: { totalCount, openCount, overdueCount },
    today,
    returnTo: req.originalUrl // forms send the user back to this exact view
  });
});

// ----- POST /events : create a manual event -----
router.post('/events', async (req, res) => {
  const fields = eventFieldsFromBody(req.body);
  const errors = validateEvent(fields);
  if (Object.keys(errors).length > 0) return goBack(req, res, 'error', Object.values(errors)[0]);

  await Event.create({ ...fields, userId: req.session.userId, source: 'Manual' });
  goBack(req, res, 'success', `"${fields.title}" was added.`);
});

// ----- POST /events/:id/update : edit an event (route parameter :id) -----
router.post('/events/:id/update', async (req, res) => {
  const fields = eventFieldsFromBody(req.body);
  const errors = validateEvent(fields);
  if (Object.keys(errors).length > 0) return goBack(req, res, 'error', Object.values(errors)[0]);

  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (!event) return goBack(req, res, 'error', 'Event not found.');

  Object.assign(event, fields);
  await event.save();
  goBack(req, res, 'success', `"${event.title}" was updated.`);
});

// ----- POST /events/:id/toggle : flip completed (no-JavaScript fallback) -----
router.post('/events/:id/toggle', async (req, res) => {
  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (event) {
    event.completed = !event.completed;
    await event.save();
  }
  goBack(req, res);
});

// ----- POST /events/:id/grade : save (or clear) a task's grade -----
router.post('/events/:id/grade', async (req, res) => {
  const { errors, values } = validateGrade(req.body);
  if (Object.keys(errors).length > 0) return goBack(req, res, 'error', Object.values(errors)[0]);

  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (!event) return goBack(req, res, 'error', 'Event not found.');

  // A course is graded out of 100, so its weights can never add up to more than 100
  if (values.gradeWeight !== null) {
    const others = await Event.find({
      userId: req.session.userId,
      courseCode: event.courseCode,
      _id: { $ne: event._id },
      gradeWeight: { $gt: 0 }
    }, { gradeWeight: 1 }).lean();
    const usedWeight = others.reduce((sum, other) => sum + other.gradeWeight, 0);
    if (usedWeight + values.gradeWeight > 100) {
      return goBack(req, res, 'error',
        `${event.courseCode} already has ${usedWeight}% graded, so this task can be worth at most ${100 - usedWeight}%.`);
    }
  }

  Object.assign(event, values);
  if (values.gradeAchieved !== null) event.completed = true; // a graded task is finished
  await event.save();
  goBack(req, res, 'success', `Grade for "${event.title}" was saved.`);
});

// ----- POST /events/:id/delete -----
router.post('/events/:id/delete', async (req, res) => {
  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (!event) return goBack(req, res, 'error', 'Event not found.');

  await event.deleteOne();
  goBack(req, res, 'success', `"${event.title}" was deleted.`);
});

module.exports = router;
