/**
 * public/js/navMenu.js
 * Opens/closes the mobile navigation menu and keeps aria-expanded in sync.
 */
const toggleButton = document.querySelector('.nav-toggle');
const nav = document.getElementById('site-nav');
function setMenuOpen(isOpen) {
  toggleButton.setAttribute('aria-expanded', String(isOpen));
  nav.classList.toggle('is-open', isOpen);
}

toggleButton.addEventListener('click', () => {
  const isOpen = toggleButton.getAttribute('aria-expanded') === 'true';
  setMenuOpen(!isOpen);
});

// Close the menu with the Escape key and return focus to the button
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('is-open')) {
    setMenuOpen(false);
    toggleButton.focus();
  }
});

