/**
 * routes/apiRoutes.js
 * JSON API used by client-side JavaScript (fetch).
 * Reads JSON request bodies and always responds with JSON.
 */
const express = require('express');
const Event = require('../models/Event');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// ----- GET /api/events/:id : one event as JSON (fills the edit dialog) -----
router.get('/events/:id', async (req, res) => {
  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }
  res.json(event);
});

// ----- PATCH /api/events/:id : JSON body { completed: true|false } -----
router.patch('/events/:id', async (req, res) => {
  const { completed } = req.body || {};

  if (typeof completed !== 'boolean') {
    return res.status(400).json({ error: '"completed" must be true or false' });
  }

  const event = await Event.findOwned(req.params.id, req.session.userId);
  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }

  event.completed = completed;
  await event.save();

  res.json({ success: true, event });
});

module.exports = router;
