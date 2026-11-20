/**
 * public/js/taskToggle.js
 * Marks a task done / not done WITHOUT reloading the page.
 * Sends a JSON body to PATCH /api/events/:id and updates the DOM from the JSON reply.
 * If JavaScript is off, the normal form POST to /events/:id/toggle still works.
 */
const toggleForms = document.querySelectorAll('.toggle-form');

// Updates the task card + matching calendar pills to reflect the new state
function renderCompleted(eventId, isCompleted, title) {
  document.querySelectorAll(`.toggle-form[data-event-id="${eventId}"]`).forEach((form) => {
    const button = form.querySelector('.toggle-btn');
    button.setAttribute('aria-pressed', String(isCompleted));
    button.setAttribute('aria-label', `Mark "${title}" as ${isCompleted ? 'not done' : 'done'}`);
    const card = form.closest('.task');
    card.classList.toggle('is-done', isCompleted);
    if (isCompleted) card.classList.remove('is-overdue');
  });
  document.querySelectorAll(`.pill[data-event-id="${eventId}"]`).forEach((pill) => {
    pill.classList.toggle('is-done', isCompleted);
  });
}

toggleForms.forEach((form) => {
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); // use fetch instead of a full page reload

    const button = form.querySelector('.toggle-btn');
    const eventId = form.dataset.eventId;
    const newState = button.getAttribute('aria-pressed') !== 'true';
    button.disabled = true;

    try {
      const response = await fetch(`/api/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ completed: newState })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Update failed');

      renderCompleted(eventId, data.event.completed, data.event.title);
    } catch (error) {
      // Fall back to the normal form submit (full reload) if the API call fails
      form.submit();
    } finally {
      button.disabled = false;
    }
  });
});
