/**
 * public/js/passwordStrength.js
 * Shows a simple strength meter under the password field while the user types.
 */
// The meter can name the field it watches with data-for (defaults to #password)
const meter = document.querySelector('.password-meter');
const passwordInput = meter ? document.getElementById(meter.dataset.for || 'password') : null;

if (meter && passwordInput) {
  const bar = meter.querySelector('.password-meter-bar');
  const text = meter.querySelector('.password-meter-text');
  const LEVELS = ['', 'Weak', 'Fair', 'Good', 'Strong'];

  // Scores 0–4: one point each for length, mixed case, a number, and a symbol
  function scorePassword(password) {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return Math.max(score, 1);
  }

  passwordInput.addEventListener('input', () => {
    const score = passwordInput.value ? scorePassword(passwordInput.value) : 0;
    meter.dataset.level = String(score);
    bar.style.width = `${score * 25}%`;
    text.textContent = score ? `Strength: ${LEVELS[score]}` : '';
  });
}
