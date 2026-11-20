/**
 * server.js
 * Entry point for the Student Timetable & Task Manager.
 * Sets up Express, Pug, express-session, and mounts all route files.
 */
const path = require('path');
const express = require('express');
const session = require('express-session');

const { connectDB } = require('./config/db');
const flashMiddleware = require('./middleware/flash');
const courseColors = require('./middleware/courseColors');
const { EVENT_TYPES, TASK_TYPES } = require('./models/Event');
const {
  formatDisplayDate, relativeDayLabel, timeRange, plural
} = require('./utils/calendarHelper');
const { isTask, eventTone, isGraded, gradePercent } = require('./utils/courseHelper');
const authRoutes = require('./routes/authRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const apiRoutes = require('./routes/apiRoutes');
const icsRoutes = require('./routes/icsRoutes');
const courseRoutes = require('./routes/courseRoutes');
const profileRoutes = require('./routes/profileRoutes');

// Settings with safe defaults so the app runs with zero configuration
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';

const app = express();

// ----- View engine -----
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

// Helpers every template can use (so routes don't have to pass them each time)
Object.assign(app.locals, {
  formatDisplayDate,
  relativeDayLabel,
  timeRange,
  plural,
  isTask,
  eventTone,
  isGraded,
  gradePercent,
  eventTypes: EVENT_TYPES, // every type (filters, edit dialog)
  taskTypes: TASK_TYPES    // types a student can pick when adding a task
});

// ----- Body parsers & static files -----
app.use(express.urlencoded({ extended: false }));   // HTML form posts
app.use(express.json({ limit: '5mb' }));             // JSON bodies (API + .ics import)
app.use(express.static(path.join(__dirname, 'public')));

// ----- Sessions (express-session remembers who is logged in) -----
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 // 1 day
  }
}));

// ----- Values available in every Pug template -----
app.use((req, res, next) => {
  res.locals.currentUser = req.session.username
    ? { id: req.session.userId, username: req.session.username }
    : null;
  res.locals.currentPath = req.path;
  next();
});
app.use(flashMiddleware);
app.use(courseColors);

// ----- Routes -----
app.use('/', authRoutes);
app.use('/', calendarRoutes);
app.use('/', courseRoutes);
app.use('/', profileRoutes);
app.use('/api', apiRoutes);
app.use('/ics', icsRoutes);

// ----- 404 handler -----
app.use((req, res) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/ics/import')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).render('error', {
    title: 'Page not found',
    status: 404,
    message: 'Sorry, the page you were looking for does not exist.'
  });
});

// ----- Error handler (never shows raw stack traces to users) -----
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  if (req.path.startsWith('/api') || req.is('application/json')) {
    return res.status(status).json({ error: 'Something went wrong on the server.' });
  }
  res.status(status).render('error', {
    title: 'Error',
    status,
    message: 'Something went wrong. Please try again.'
  });
});

// ----- Start: connect to MongoDB first, then listen -----
async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

start();
