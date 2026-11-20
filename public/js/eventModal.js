/**
 * public/js/eventModal.js
 * Opens the native <dialog> to view/edit an event.
 * The event's details are loaded from the JSON API: GET /api/events/:id
 */
import { clearFormErrors } from './validation.js';

const dialog = document.getElementById('event-dialog');
const form = document.getElementById('edit-event-form');
// Only pages that include the edit dialog use this script
if (dialog && form) {
  const metaText = document.getElementById('dialog-meta');
  const editableFields = ['title', 'courseCode', 'type', 'date', 'time', 'location', 'description'];
  let lastTrigger = null; // element that opened the dialog, to return focus later

  // Copies the event's values into the edit form
  function fillForm(event) {
    editableFields.forEach((name) => {
      const field = form.elements[name];
      if (field) field.value = event[name] || '';
    });
    if (form.elements.courseCode.value === 'GENERAL') form.elements.courseCode.value = '';

    form.action = `/events/${event._id}/update`;
    const sourceLabel = event.source === 'Manual' ? 'Added manually' : 'Imported from timetable';
    const statusLabel = event.completed ? 'Completed' : 'Not completed';
    metaText.textContent = `${sourceLabel} · ${statusLabel}`;
  }

  async function openEvent(eventId, trigger) {
    lastTrigger = trigger;
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(eventId)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Could not load event');
      const event = await response.json();

      clearFormErrors(form);
      fillForm(event);
      dialog.showModal();
      form.elements.title.focus();
    } catch (error) {
      window.alert('Sorry, that event could not be loaded. Please refresh the page.');
    }
  }

  // Any element with .js-open-event + data-event-id opens the dialog (event delegation)
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('.js-open-event');
    if (trigger) openEvent(trigger.dataset.eventId, trigger);
  });

  // Close with the ✕ / Cancel buttons, or by clicking the dark backdrop outside the form
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('.js-close-dialog')) dialog.close();
  });

  // Return keyboard focus to whatever opened the dialog
  dialog.addEventListener('close', () => {
    if (lastTrigger) lastTrigger.focus();
  });
}
