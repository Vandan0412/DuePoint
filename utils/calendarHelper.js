/**
 * utils/calendarHelper.js
 * Date helpers and the data for the hand-made monthly calendar grid.
 * Dates are 'YYYY-MM-DD' strings; all date math uses UTC so the
 * server's timezone can never shift a day.
 */

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_MS = 86400000;

// Pads a number to two digits: 7 -> "07"
function pad(number) {
  return String(number).padStart(2, '0');
}

// 'YYYY-MM-DD' -> a UTC Date at midnight
function toUtcDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

// A UTC Date -> 'YYYY-MM-DD'
function toDateString(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

// Today's date as 'YYYY-MM-DD' in the server's local time
function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Adds n days to a 'YYYY-MM-DD' string
function addDays(dateString, n) {
  return toDateString(new Date(toUtcDate(dateString).getTime() + n * DAY_MS));
}

/**
 * Reads ?month=YYYY-MM. Falls back to the current month if missing or invalid.
 * Returns { year, monthIndex } where monthIndex is 0–11.
 */
function parseMonthParam(monthParam) {
  if (typeof monthParam === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
    const [year, month] = monthParam.split('-').map(Number);
    return { year, monthIndex: month - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

// 'YYYY-MM' of the month `delta` months away
function shiftMonth(year, monthIndex, delta) {
  return toDateString(new Date(Date.UTC(year, monthIndex + delta, 1))).slice(0, 7);
}

/**
 * Builds a list of weeks (Sunday → Saturday) covering the whole month.
 * Each day: { date, dayNumber, inMonth, isToday, events[] }
 */
function buildMonthGrid(year, monthIndex, events) {
  const today = todayString();

  // Group events by date for quick lookup
  const eventsByDate = {};
  for (const event of events) {
    (eventsByDate[event.date] = eventsByDate[event.date] || []).push(event);
  }

  // Start on the Sunday on/before the 1st; stop once a full week passes the month's end
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const day = new Date(firstOfMonth.getTime() - firstOfMonth.getUTCDay() * DAY_MS);

  const weeks = [];
  do {
    const week = [];
    for (let i = 0; i < 7; i += 1) {
      const date = toDateString(day);
      week.push({
        date,
        dayNumber: day.getUTCDate(),
        inMonth: day.getUTCMonth() === monthIndex,
        isToday: date === today,
        events: eventsByDate[date] || []
      });
      day.setUTCDate(day.getUTCDate() + 1);
    }
    weeks.push(week);
  } while (day.getUTCMonth() === monthIndex);

  return {
    weeks,
    label: `${MONTH_NAMES[monthIndex]} ${year}`,
    monthValue: `${year}-${pad(monthIndex + 1)}`,
    prevMonth: shiftMonth(year, monthIndex, -1),
    nextMonth: shiftMonth(year, monthIndex, 1)
  };
}

// Formats 'YYYY-MM-DD' as e.g. "Wed, Nov 18"
function formatDisplayDate(dateString) {
  return toUtcDate(dateString).toLocaleDateString('en-CA', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'
  });
}

// "Today", "Tomorrow", "Yesterday", "In 3 days", "2 days ago"
function relativeDayLabel(dateString, today) {
  const days = Math.round((toUtcDate(dateString) - toUtcDate(today)) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

// An event's time as "12:00" or "12:00–14:00" ('' when it has no time)
function timeRange(event) {
  if (!event.time) return '';
  return event.endTime ? `${event.time}–${event.endTime}` : event.time;
}

// The end time of a timed event: its own endTime, or one hour later (capped at 23:59)
function endTimeOf(event) {
  if (event.endTime && event.endTime > event.time) return event.endTime;
  const [hour, minute] = event.time.split(':').map(Number);
  return hour >= 23 ? '23:59' : `${pad(hour + 1)}:${pad(minute)}`;
}

// plural(1, 'task') -> 'task', plural(3, 'class', 'classes') -> 'classes'
function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

module.exports = {
  pad,
  toUtcDate,
  toDateString,
  todayString,
  addDays,
  parseMonthParam,
  buildMonthGrid,
  formatDisplayDate,
  relativeDayLabel,
  timeRange,
  endTimeOf,
  plural
};
