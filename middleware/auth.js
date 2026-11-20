/**
 * middleware/auth.js
 * Protects private routes. Page requests are redirected to /login;
 * API (JSON) requests receive a 401 JSON response instead.
 */
function requireAuth(req, res, next) {
  if (req.session.userId) {
    return next();
  }
  if (req.baseUrl === '/api' || req.is('application/json')) {
    return res.status(401).json({ error: 'Not logged in' });
  }
  req.session.flash = { type: 'error', text: 'Please log in to continue.' };
  return res.redirect('/login');
}

// Keeps logged-in users away from the login/register pages
function redirectIfLoggedIn(req, res, next) {
  if (req.session.userId) {
    return res.redirect('/dashboard');
  }
  return next();
}

module.exports = { requireAuth, redirectIfLoggedIn };
