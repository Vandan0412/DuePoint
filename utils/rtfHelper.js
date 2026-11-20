/**
 * utils/rtfHelper.js
 * A small, dependency-free reader and writer for college timetable .rtf files.
 *
 * parseTimetable(text)      -> array of plain event objects ready for Mongo
 * generateRTF(events)       -> .rtf file contents
 *
 * The college timetable lists one block per course section, e.g.
 *
 *   Course Name: Web Programming
 *   Course Code: CST8326
 *   Section: 301
 *   Delivery: Lab
 *   Professor: Hala Own
 *   Room Number/ Location: WB410, Woodroffe
 *   Day of Class: Wednesday
 *   Time: 12:00 until 14:00
 *   Start Date: 09-Sep-2026
 *   End Date: 09-Dec-2026
 *
 * Each block becomes one event per week between Start Date and End Date.
 * The file may be real RTF ({\rtf1 ...}) or plain text saved with a .rtf name.
 */
const { pad, toUtcDate, toDateString } = require('./calendarHelper');

const MAX_EVENTS = 1000;              // safety cap for a single import
const MAX_WEEKS_PER_BLOCK = 60;       // a block can't repeat for more than ~1 year
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* ======================================================================
 * RTF -> PLAIN TEXT
 * ====================================================================== */

/**
 * Turns RTF into plain text with a few regular expressions.
 * The college timetable is usually plain text saved with a .rtf name, so it is
 * returned unchanged. Real RTF (e.g. this app's own export) starts with "{\rtf":
 * line breaks become new lines and formatting codes and braces are removed.
 * Lines without a "Label: value" (like the font name) are ignored later anyway.
 */
function rtfToPlainText(text) {
  if (!text.trim().startsWith('{\\rtf')) return text; // already plain text

  return text
    .replace(/\r?\n/g, '')                                   // raw new lines mean nothing in RTF
    .replace(/\\\\/g, '\u0001')                              // hide escaped symbols \\ \{ \} for now
    .replace(/\\\{/g, '\u0002')
    .replace(/\\\}/g, '\u0003')
    .replace(/\\(par|line)\b ?/g, '\n')                      // paragraph / line break
    .replace(/\\u(-?\d+)\??/g, (match, code) => String.fromCharCode(code < 0 ? 65536 + Number(code) : Number(code)))
    .replace(/\\'([0-9a-f]{2})/gi, (match, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, '')                        // any other formatting word (\b, \fs22 …)
    .replace(/\\\*/g, '')
    .replace(/[{}]/g, '')                                    // group braces
    .replace(/\u0001/g, '\\')                                // put the escaped symbols back
    .replace(/\u0002/g, '{')
    .replace(/\u0003/g, '}');
}

/* ======================================================================
 * PARSING THE TIMETABLE TEXT
 * ====================================================================== */

// "09-Sep-2026", "9 Sep 2026", "2026-09-09" -> '2026-09-09' (or null)
function parseDate(value) {
  const text = value.trim();

  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) return `${match[1]}-${pad(+match[2])}-${pad(+match[3])}`;

  match = /^(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/,]+(\d{4})$/.exec(text);
  if (match) {
    const monthIndex = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase());
    if (monthIndex === -1) return null;
    return `${match[3]}-${pad(monthIndex + 1)}-${pad(+match[1])}`;
  }
  return null;
}

// "12:00", "8:00", "1:30 PM" -> 'HH:MM' (24h) or ''
function parseClock(value) {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(value.trim());
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = (match[3] || '').toLowerCase();
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return '';
  return `${pad(hour)}:${pad(minute)}`;
}

// "12:00 until 14:00" / "12:00 - 14:00" / "12:00 to 14:00" -> { time, endTime }
function parseTimeRange(value) {
  const [startText = '', endText = ''] = value.split(/\s*(?:until|to|-|–)\s*/i);
  return { time: parseClock(startText), endTime: parseClock(endText) };
}

// Maps the college's "Delivery" wording onto this app's event types
function deliveryToType(delivery) {
  const text = (delivery || '').toLowerCase();
  if (text.includes('lab')) return 'Lab';
  if (text.includes('practical') && text.includes('midterm')) return 'Practical-Midterm';
  if (text.includes('practical') && text.includes('final')) return 'Practical-Final';
  if (text.includes('midterm')) return 'Midterm';
  if (text.includes('final') || text.includes('exam') || text.includes('assessment')) return 'Final';
  if (text.includes('quiz') || text.includes('test')) return 'Quiz';
  return 'Lecture'; // Theory, Lecture, Online, Hybrid…
}

// Normalises a label like "Room Number/ Location" -> "room number/ location"
function normaliseLabel(label) {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Splits the text into blocks of { label: value }.
 * A new block starts whenever "Course Name" appears again.
 */
function splitIntoBlocks(text) {
  const blocks = [];
  let current = null;

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const colonIndex = rawLine.indexOf(':');
    if (colonIndex === -1) continue;

    const label = normaliseLabel(rawLine.slice(0, colonIndex));
    const value = rawLine.slice(colonIndex + 1).trim();
    if (!label) continue;

    if (label === 'course name' || !current) {
      current = {};
      blocks.push(current);
    }
    current[label] = value;
  }
  return blocks;
}

// Finds the first value whose label contains any of the given words
function pick(block, ...words) {
  const key = Object.keys(block).find((label) => words.some((word) => label.includes(word)));
  return key ? block[key] : '';
}

// Every date between start and end (inclusive) that falls on the given weekday
function weeklyDates(startDate, endDate, weekdayIndex) {
  const cursor = toUtcDate(startDate);

  // Move forward to the first matching weekday
  if (weekdayIndex >= 0) {
    while (cursor.getUTCDay() !== weekdayIndex) cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const dates = [];
  while (toDateString(cursor) <= endDate && dates.length < MAX_WEEKS_PER_BLOCK) {
    dates.push(toDateString(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return dates;
}

/**
 * Parses timetable text (plain or RTF) and returns event objects:
 * { title, courseCode, type, date, time, endTime, location, description }
 */
function parseTimetable(rawText) {
  const blocks = splitIntoBlocks(rtfToPlainText(rawText));
  const results = [];

  for (const block of blocks) {
    const courseName = pick(block, 'course name', 'course title', 'title');
    const startDate = parseDate(pick(block, 'start date', 'date'));
    if (!courseName || !startDate) continue;

    const endDate = parseDate(pick(block, 'end date')) || startDate;
    const weekdayIndex = DAY_NAMES.indexOf(pick(block, 'day').trim().toLowerCase());
    const { time, endTime } = parseTimeRange(pick(block, 'time'));
    const courseCode = pick(block, 'course code').replace(/\s+/g, '').toUpperCase().slice(0, 20) || 'GENERAL';
    const delivery = pick(block, 'delivery', 'type');

    // Notes: use an explicit "Notes" line if present, otherwise build one from the extra details
    const section = pick(block, 'section');
    const professor = pick(block, 'professor', 'instructor');
    // (exported Notes store line breaks as " | ", so turn those back into newlines)
    const notes = pick(block, 'notes', 'description').replace(/ \| /g, '\n') || [
      delivery && `Delivery: ${delivery}`,
      section && `Section: ${section}`,
      professor && `Professor: ${professor}`
    ].filter(Boolean).join('\n');

    // One-day blocks (e.g. a final exam) keep their exact date even if the weekday doesn't match
    const dates = startDate === endDate ? [startDate] : weeklyDates(startDate, endDate, weekdayIndex);

    for (const date of dates) {
      results.push({
        title: courseName.slice(0, 120),
        courseCode,
        type: deliveryToType(delivery),
        date,
        time,
        endTime: endTime > time ? endTime : '',
        location: pick(block, 'location', 'room').slice(0, 120),
        description: notes.slice(0, 1000)
      });
      if (results.length >= MAX_EVENTS) return results;
    }
  }
  return results;
}

/* ======================================================================
 * GENERATING RTF
 * ====================================================================== */

// Escapes text for RTF: backslash, braces, and any non-ASCII character as \uN?
function escapeRtf(value = '') {
  let output = '';
  for (const char of String(value)) {
    const code = char.codePointAt(0);
    if (char === '\\' || char === '{' || char === '}') output += `\\${char}`;
    else if (char === '\n') output += '\\line ';
    else if (code > 127) {
      // RTF \u takes a signed 16-bit number; characters above U+FFFF are written as a "?"
      output += code > 0xffff ? '?' : `\\u${code > 32767 ? code - 65536 : code}?`;
    } else output += char;
  }
  return output;
}

// '2026-09-09' -> '09-Sep-2026' (same style as the college timetable)
function displayDate(dateString) {
  const [year, month, day] = dateString.split('-');
  const monthName = MONTHS[Number(month) - 1];
  return `${day}-${monthName[0].toUpperCase()}${monthName.slice(1)}-${year}`;
}

// Weekday name for 'YYYY-MM-DD'
function weekdayName(dateString) {
  const name = DAY_NAMES[toUtcDate(dateString).getUTCDay()];
  return name[0].toUpperCase() + name.slice(1);
}

// Event type -> the wording the college timetable uses
function typeToDelivery(type) {
  return { Lecture: 'Theory', Final: 'Final Assessment' }[type] || type;
}

/**
 * Builds a readable .rtf document. Each event is written in the same
 * "Label: value" layout as the college timetable, so the file can be
 * opened in Word/WordPad AND imported back into this app.
 */
function generateRTF(events) {
  const lines = [
    '{\\rtf1\\ansi\\deff0',
    '{\\fonttbl{\\f0\\fswiss Arial;}}',
    '\\f0\\fs22',
    '{\\b\\fs32 Student Schedule\\par}',
    `{\\i Exported ${escapeRtf(new Date().toDateString())} \\u8212? ${events.length} event(s)\\par}`,
    '\\par'
  ];

  const field = (label, value) => `{\\b ${escapeRtf(label)}:} ${escapeRtf(value)}\\par`;

  for (const event of events) {
    const timeText = event.time
      ? `${event.time}${event.endTime ? ` until ${event.endTime}` : ''}`
      : 'All day';

    lines.push(field('Course Name', event.title));
    if (event.courseCode && event.courseCode !== 'GENERAL') lines.push(field('Course Code', event.courseCode));
    lines.push(field('Delivery', typeToDelivery(event.type)));
    if (event.location) lines.push(field('Room Number/ Location', event.location));
    lines.push(field('Day of Class', weekdayName(event.date)));
    lines.push(field('Time', timeText));
    lines.push(field('Start Date', displayDate(event.date)));
    lines.push(field('End Date', displayDate(event.date)));
    if (event.description) lines.push(field('Notes', event.description.replace(/\n/g, ' | ')));
    if (event.completed) lines.push(field('Status', 'Completed'));
    lines.push('\\par');
  }

  lines.push('}');
  return lines.join('\r\n');
}

module.exports = { parseTimetable, generateRTF };
