/**
 * utils/icsHelper.js
 * A small, dependency-free iCalendar (RFC 5545) generator.
 *
 * generateICS(events) -> .ics file contents (string with CRLF line endings)
 * The file can be imported into Google Calendar, Apple Calendar or Outlook.
 */
const { addDays, endTimeOf } = require('./calendarHelper');
const { eventSummary } = require('./courseHelper');

// Escapes text for iCalendar: backslash, semicolon, comma, newline
function escapeText(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

// RFC 5545 says lines should be at most 75 characters; longer ones are folded
function foldLine(line) {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) {
    parts.push(` ${line.slice(i, i + 74)}`);
  }
  return parts.join('\r\n');
}

// '2026-09-09' -> '20260909' and '14:05' -> '140500'
const compactDate = (dateString) => dateString.replace(/-/g, '');
const compactTime = (time) => `${time.replace(':', '')}00`;

/**
 * Builds the .ics file for a list of events.
 * Timed events end at their endTime (or 1 hour later); events without a time become all-day events.
 */
function generateICS(events) {
  // Current time in UTC as 'YYYYMMDDTHHMMSSZ' (DTSTAMP)
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CST8326//DuePoint//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Student Schedule'
  ];

  for (const event of events) {
    const day = compactDate(event.date);
    lines.push('BEGIN:VEVENT', `UID:${event._id}@student-calendar.local`, `DTSTAMP:${stamp}`);

    if (event.time) {
      lines.push(`DTSTART:${day}T${compactTime(event.time)}`, `DTEND:${day}T${compactTime(endTimeOf(event))}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${compactDate(addDays(event.date, 1))}`);
    }

    lines.push(`SUMMARY:${escapeText(eventSummary(event))}`);
    if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    lines.push(`CATEGORIES:${escapeText(event.type)}`, 'END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

module.exports = { generateICS };
