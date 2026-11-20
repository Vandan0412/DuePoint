/**
 * middleware/courseColors.js
 * Gives every course its own colour. The user's course codes are sorted and
 * each one gets a slot in the course palette (cc-0 … cc-8 in style.css).
 *
 * Templates call courseColor(eventOrCode) and get a class name such as "cc-3".
 * Personal events and events without a course get the neutral "cc-none".
 */
const Event = require('../models/Event');
const { normalizeCode } = require('../utils/courseHelper');

const COURSE_COLOR_COUNT = 9; // must match the .cc-N classes in style.css

async function courseColors(req, res, next) {
  res.locals.courseColor = () => 'cc-none';

  // Only needed when a logged-in user loads a page
  if (!req.session.userId || req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ics')) {
    return next();
  }

  const codes = await Event.distinct('courseCode', { userId: req.session.userId, type: { $ne: 'Personal' } });
  const sortedCodes = [...new Set(codes.map(normalizeCode))].filter((code) => code !== 'GENERAL').sort();

  res.locals.courseColor = (item) => {
    const isEvent = typeof item === 'object' && item !== null;
    if (isEvent && item.type === 'Personal') return 'cc-none';
    const index = sortedCodes.indexOf(normalizeCode(isEvent ? item.courseCode : item));
    return index === -1 ? 'cc-none' : `cc-${index % COURSE_COLOR_COUNT}`;
  };
  return next();
}

module.exports = courseColors;
