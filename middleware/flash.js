/**
 * middleware/flash.js
 * One-time messages ("Event added!") that survive a single redirect.
 * A route sets req.session.flash = { type, text }; this middleware moves it
 * into res.locals.flash for the next rendered page and then deletes it.
 */
function flashMiddleware(req, res, next) {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
}

module.exports = flashMiddleware;
