/**
 * utils/csvHelper.js
 * Builds a .csv file in the column layout that Google Calendar and Outlook
 * both accept for importing events (Subject, Start Date, Start Time, …).
 */
const { endTimeOf } = require('./calendarHelper');
const { eventSummary } = require('./courseHelper');

// Wraps a value in quotes when it contains a comma, quote or newline
function csvCell(value = '') {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// '2026-09-09' -> '09/09/2026' (MM/DD/YYYY, the format both calendars expect)
function usDate(dateString) {
  const [year, month, day] = dateString.split('-');
  return `${month}/${day}/${year}`;
}

// '14:05' -> '2:05 PM'
function twelveHour(time) {
  const [hour, minute] = time.split(':');
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) >= 12 ? 'PM' : 'AM'}`;
}

function generateCSV(events) {
  const rows = [[
    'Subject', 'Start Date', 'Start Time', 'End Date', 'End Time',
    'All Day Event', 'Description', 'Location'
  ]];

  for (const event of events) {
    const hasTime = Boolean(event.time);
    rows.push([
      eventSummary(event),
      usDate(event.date),
      hasTime ? twelveHour(event.time) : '',
      usDate(event.date),
      hasTime ? twelveHour(endTimeOf(event)) : '',
      hasTime ? 'False' : 'True',
      event.description || '',
      event.location || ''
    ]);
  }

  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

module.exports = { generateCSV };
