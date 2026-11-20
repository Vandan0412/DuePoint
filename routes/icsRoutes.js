/**
 * routes/icsRoutes.js
 * Import a college timetable (.rtf) and export all events as .ics, .rtf or .csv.
 *
 * Import is a JSON endpoint: the browser reads the file with FileReader
 * and sends { fileName, fileText }. The server answers with JSON.
 */
const express = require('express');
const Event = require('../models/Event');
const { requireAuth } = require('../middleware/auth');
const { generateICS } = require('../utils/icsHelper');
const { parseTimetable, generateRTF } = require('../utils/rtfHelper');
const { generateCSV } = require('../utils/csvHelper');
const { todayString } = require('../utils/calendarHelper');
const { IMPORTED_SOURCES } = require('../utils/courseHelper');

const router = express.Router();

router.use(requireAuth);

// Export formats the user can choose from on the calendar page
const EXPORT_FORMATS = {
  ics: { contentType: 'text/calendar; charset=utf-8', build: generateICS },
  rtf: { contentType: 'application/rtf; charset=utf-8', build: generateRTF },
  csv: { contentType: 'text/csv; charset=utf-8', build: generateCSV }
};

// Same title, date and time = the same imported event
const eventKey = (event) => `${event.title}|${event.date}|${event.time}`;

// ----- POST /ics/import : JSON body { fileName, fileText } -> JSON { success, imported, skipped } -----
router.post('/import', async (req, res) => {
  const { fileName = '', fileText = '' } = req.body || {};
  const userId = req.session.userId;

  if (typeof fileText !== 'string' || !fileText.trim()) {
    return res.status(400).json({ success: false, error: 'The file is empty.' });
  }
  // Students import their college timetable as an .rtf file only
  if (typeof fileName !== 'string' || (fileName && !fileName.toLowerCase().endsWith('.rtf'))) {
    return res.status(400).json({ success: false, error: 'Please choose your timetable .rtf file.' });
  }

  const parsedEvents = parseTimetable(fileText);
  if (parsedEvents.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'No classes were found. The file needs "Course Name", "Start Date" and "Time" lines.'
    });
  }

  // Skip events that were already imported so re-importing is safe
  const existing = await Event.find({ userId, source: { $in: IMPORTED_SOURCES } }, { title: 1, date: 1, time: 1 }).lean();
  const existingKeys = new Set(existing.map(eventKey));

  // Anything dated before the day of the import has already happened, so it is
  // saved as completed (it still shows everywhere, just ticked off)
  const today = todayString();
  const documents = parsedEvents
    .filter((event) => !existingKeys.has(eventKey(event)))
    .map((event) => ({ ...event, userId, source: 'RTF', completed: event.date < today }));

  const inserted = documents.length ? await Event.insertMany(documents) : [];
  const skipped = parsedEvents.length - inserted.length;
  const pastCount = documents.filter((event) => event.completed).length;

  // On a re-import, older imported events that are still open get ticked off too
  await Event.updateMany(
    { userId, source: { $in: IMPORTED_SOURCES }, date: { $lt: today }, completed: false },
    { completed: true }
  );

  req.session.flash = {
    type: 'success',
    text: `Imported ${inserted.length} event(s) from your timetable${skipped ? ` (${skipped} already existed)` : ''}.`
      + (pastCount ? ` ${pastCount} event(s) before today were marked as completed.` : '')
  };
  res.json({ success: true, imported: inserted.length, skipped, markedCompleted: pastCount });
});

// ----- POST /ics/clear : removes all imported timetable events for this user -----
router.post('/clear', async (req, res) => {
  const result = await Event.deleteMany({ userId: req.session.userId, source: { $in: IMPORTED_SOURCES } });
  req.session.flash = { type: 'success', text: `Removed ${result.deletedCount} imported event(s).` };
  res.redirect('/calendar');
});

// ----- GET /ics/export?format=ics|rtf|csv : download every event -----
router.get('/export', async (req, res) => {
  const formatName = Object.hasOwn(EXPORT_FORMATS, req.query.format) ? req.query.format : 'ics';
  const format = EXPORT_FORMATS[formatName];

  const events = await Event.find({ userId: req.session.userId }).sort({ date: 1, time: 1 }).lean();

  res.set({
    'Content-Type': format.contentType,
    'Content-Disposition': `attachment; filename="duepoint-schedule.${formatName}"`
  });
  res.send(format.build(events));
});

module.exports = router;
