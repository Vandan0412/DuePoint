/**
 * public/js/miniCalendar.js
 * Draws a small month calendar inside every course card on /courses.
 *
 * Each <section class="mini-cal"> carries its course's events as JSON in
 * data-events (escaped by Pug) and today's date in data-today.
 *   - Everything is drawn in the course's colour (the .mini-cal has a cc-N class).
 *   - Days with tasks get dots: solid for tasks, dark for exams.
 *   - Days with classes only get a light underline.
 *   - ‹ / › switch months, "Today" jumps back.
 *   - Clicking a day lists that day's events below the grid; each one opens
 *     the shared edit dialog (eventModal.js listens for .js-open-event clicks).
 * Everything is built with DOM methods + textContent (never innerHTML) so
 * event titles can't inject HTML.
 */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function pad(number) {
  return String(number).padStart(2, '0');
}

function dateKey(year, monthIndex, day) {
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

// Creates an element with optional class names and text
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Creates a type="button" button, with an aria-label when the text is only a symbol
function makeButton(className, text, ariaLabel) {
  const button = el('button', className, text);
  button.type = 'button';
  if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
  return button;
}

function formatLongDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-CA', {
    weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC'
  });
}

function setupMiniCalendar(root) {
  let events = [];
  try {
    events = JSON.parse(root.dataset.events || '[]');
  } catch (error) {
    events = [];
  }
  const today = root.dataset.today;
  const courseCode = root.dataset.course || '';

  // Group events by date for quick lookup
  const eventsByDate = {};
  events.forEach((event) => {
    (eventsByDate[event.date] = eventsByDate[event.date] || []).push(event);
  });

  // Start on the month of the next open deadline (or this month if none)
  const nextDeadline = events.find((event) => event.isTask && !event.completed && event.date >= today);
  const startKey = (nextDeadline ? nextDeadline.date : today).split('-').map(Number);
  let viewYear = startKey[0];
  let viewMonth = startKey[1] - 1;
  let selectedKey = nextDeadline ? nextDeadline.date : null;

  root.textContent = '';

  // ----- Toolbar -----
  const toolbar = el('div', 'mini-cal-toolbar');
  const prevButton = makeButton('btn btn-icon btn-icon-small', '‹', 'Previous month');
  const title = el('h3', 'mini-cal-title');
  title.setAttribute('aria-live', 'polite');
  const nextButton = makeButton('btn btn-icon btn-icon-small', '›', 'Next month');
  const todayButton = makeButton('btn btn-outline btn-small mini-cal-today', 'Today');
  toolbar.append(prevButton, title, nextButton, todayButton);

  // ----- Grid + day details -----
  const grid = el('div', 'mini-cal-grid');
  const details = el('div', 'mini-cal-details');
  details.setAttribute('aria-live', 'polite');

  // ----- Legend -----
  const legend = el('p', 'mini-cal-legend');
  [['mini-dot tone-task', 'Task'], ['mini-dot tone-exam', 'Exam'], ['legend-class', 'Class day']]
    .forEach(([swatchClass, label]) => {
      const item = el('span', 'legend-item');
      item.append(el('span', swatchClass), document.createTextNode(` ${label}`));
      legend.append(item);
    });

  root.append(toolbar, grid, legend, details);

  function renderDetails() {
    details.textContent = '';
    if (!selectedKey) return;

    const dayEvents = eventsByDate[selectedKey] || [];
    details.append(el('h4', 'mini-cal-details-title', formatLongDate(selectedKey)));

    if (dayEvents.length === 0) {
      details.append(el('p', 'muted mini-cal-none', `Nothing for ${courseCode} on this day.`));
      return;
    }

    const list = el('ul', 'mini-cal-events');
    dayEvents.forEach((event) => {
      const item = el('li');
      const button = makeButton(`pill js-open-event ${event.tone}${event.completed ? ' is-done' : ''}`);
      button.dataset.eventId = event.id;
      button.append(el('strong', '', `[${event.type}]`));
      button.append(document.createTextNode(` ${event.time ? `${event.time} ` : ''}${event.title}`));
      item.append(button);
      list.append(item);
    });
    details.append(list);
  }

  function render() {
    title.textContent = `${MONTH_NAMES[viewMonth]} ${viewYear}`;
    grid.textContent = '';

    const headRow = el('div', 'mini-cal-row');
    DAY_LETTERS.forEach((letter) => {
      const head = el('span', 'mini-cal-head', letter);
      head.setAttribute('aria-hidden', 'true');
      headRow.append(head);
    });
    grid.append(headRow);

    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    let row = null;
    for (let cell = 0; cell < totalCells; cell += 1) {
      if (cell % 7 === 0) {
        row = el('div', 'mini-cal-row');
        grid.append(row);
      }

      const dayNumber = cell - firstWeekday + 1;
      if (dayNumber < 1 || dayNumber > daysInMonth) {
        const blank = el('span', 'mini-cal-day is-blank');
        row.append(blank);
        continue;
      }

      const key = dateKey(viewYear, viewMonth, dayNumber);
      const dayEvents = eventsByDate[key] || [];
      const deadlines = dayEvents.filter((event) => event.isTask);
      const openDeadlines = deadlines.filter((event) => !event.completed);

      const button = makeButton('mini-cal-day');
      button.dataset.date = key;
      button.append(el('span', 'mini-cal-num', String(dayNumber)));

      if (key === today) button.classList.add('is-today');
      if (key === selectedKey) button.classList.add('is-selected');
      if (dayEvents.length > deadlines.length) button.classList.add('has-class');
      if (openDeadlines.length) button.classList.add('has-deadline');
      if (openDeadlines.length && key < today) button.classList.add('is-overdue');

      // One dot per task (max 3): solid for tasks, dark for exams
      if (deadlines.length) {
        const dots = el('span', 'mini-dots');
        deadlines.slice(0, 3).forEach((event) => {
          dots.append(el('span', `mini-dot ${event.tone}`));
        });
        button.append(dots);
      }

      // Screen-reader label, e.g. "November 20: 1 deadline, 1 class"
      const classCount = dayEvents.length - deadlines.length;
      const parts = [];
      if (deadlines.length) parts.push(`${deadlines.length} task${deadlines.length === 1 ? '' : 's'}`);
      if (classCount) parts.push(`${classCount} class${classCount === 1 ? '' : 'es'}`);
      button.setAttribute('aria-label',
        `${MONTH_NAMES[viewMonth]} ${dayNumber}${key === today ? ' (today)' : ''}: ${parts.join(', ') || 'nothing scheduled'}`);
      button.setAttribute('aria-pressed', String(key === selectedKey));

      row.append(button);
    }

    renderDetails();
  }

  function changeMonth(delta) {
    const date = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    viewYear = date.getUTCFullYear();
    viewMonth = date.getUTCMonth();
    render();
  }

  prevButton.addEventListener('click', () => changeMonth(-1));
  nextButton.addEventListener('click', () => changeMonth(1));
  todayButton.addEventListener('click', () => {
    const [y, m] = today.split('-').map(Number);
    viewYear = y;
    viewMonth = m - 1;
    selectedKey = today;
    render();
  });

  // Event delegation: one listener for every day button
  grid.addEventListener('click', (event) => {
    const dayButton = event.target.closest('.mini-cal-day[data-date]');
    if (!dayButton) return;
    selectedKey = selectedKey === dayButton.dataset.date ? null : dayButton.dataset.date;
    render();
    const again = grid.querySelector(`[data-date="${dayButton.dataset.date}"]`);
    if (again) again.focus();
  });

  render();
}

document.querySelectorAll('.mini-cal[data-events]').forEach(setupMiniCalendar);
