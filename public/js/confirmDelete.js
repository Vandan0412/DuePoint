/**
 * public/js/confirmDelete.js
 * Asks "Are you sure?" before any form with a data-confirm attribute is submitted.
 */
document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    // Don't ask if validation.js already stopped the form (e.g. an empty password)
    if (event.defaultPrevented) return;
    if (!window.confirm(form.dataset.confirm)) {
      event.preventDefault();
    }
  });
});
