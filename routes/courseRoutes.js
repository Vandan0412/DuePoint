/**
 * routes/courseRoutes.js
 *   GET /courses        : a grid of course cards
 *   GET /courses/:code  : one course — its tasks, next classes and a mini calendar
 *   POST /courses/:code/delete : delete the course (all of its events)
 */
const express = require('express');
const Event = require('../models/Event');
const { requireAuth } = require('../middleware/auth');
const { todayString, addDays } = require('../utils/calendarHelper');
const { normalizeCode, summarizeCourses } = require('../utils/courseHelper');

const router = express.Router();

router.use('/courses', requireAuth);

// All of the logged-in user's courses
async function loadCourses(userId, today) {
  const events = await Event.find({ userId }).lean();
  return summarizeCourses(events, today);
}

// ----- GET /courses -----
router.get('/courses', async (req, res) => {
  const today = todayString();
  res.render('courses', {
    title: 'Courses',
    courses: await loadCourses(req.session.userId, today),
    today,
    soonDate: addDays(today, 2)
  });
});

// ----- GET /courses/:code (route parameter :code) -----
router.get('/courses/:code', async (req, res) => {
  const today = todayString();
  const code = normalizeCode(req.params.code);
  const course = (await loadCourses(req.session.userId, today)).find((item) => item.code === code);

  if (!course) {
    req.session.flash = { type: 'error', text: `No course "${code}" was found.` };
    return res.redirect('/courses');
  }

  res.render('course', {
    title: course.code,
    course,
    today,
    soonDate: addDays(today, 2),
    returnTo: course.url
  });
});

// ----- POST /courses/:code/delete : delete a course = all of its events -----
// (Personal events are never part of a course, so they are kept.)
router.post('/courses/:code/delete', async (req, res) => {
  const code = normalizeCode(req.params.code);
  const events = await Event.find({ userId: req.session.userId, type: { $ne: 'Personal' } }, { courseCode: 1 }).lean();
  const ids = events.filter((event) => normalizeCode(event.courseCode) === code).map((event) => event._id);

  if (code === 'GENERAL' || ids.length === 0) {
    req.session.flash = { type: 'error', text: `No course "${code}" was found.` };
    return res.redirect('/courses');
  }

  await Event.deleteMany({ userId: req.session.userId, _id: { $in: ids } });
  req.session.flash = { type: 'success', text: `${code} and its ${ids.length} event(s) were deleted.` };
  res.redirect('/courses');
});

module.exports = router;
