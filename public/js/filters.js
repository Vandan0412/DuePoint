/**
 * public/js/filters.js
 * Submits the filter form as soon as a dropdown changes,
 * so the page reloads with the filtered results right away.
 */
const filterForm = document.getElementById('filter-form');
if (filterForm) {
  filterForm.querySelectorAll('.js-auto-submit').forEach((select) => {
    select.addEventListener('change', () => filterForm.submit());
  });
}
