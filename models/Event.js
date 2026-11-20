/**
 * models/Event.js
 * A calendar event or task that belongs to one user.
 * Dates are stored as 'YYYY-MM-DD' strings to avoid timezone off-by-one bugs,
 * and they sort correctly as plain strings.
 */
const mongoose = require('mongoose');

// Types a student can pick when adding a task
const TASK_TYPES = ['Lab', 'Assignment', 'Quiz', 'Midterm', 'Final', 'Practical-Midterm', 'Practical-Final', 'Personal'];
// Lecture is only used for classes imported from a timetable
const EVENT_TYPES = ['Lecture', ...TASK_TYPES];

const eventSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  courseCode: { type: String, uppercase: true, trim: true, default: 'GENERAL', maxlength: 20 },
  type: { type: String, enum: EVENT_TYPES, default: 'Assignment' },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  time: { type: String, default: '' },          // 'HH:MM' (24h) or empty
  endTime: { type: String, default: '' },       // 'HH:MM' end of a class (from imports) or empty
  location: { type: String, trim: true, default: '', maxlength: 120 },
  description: { type: String, trim: true, default: '', maxlength: 1000 },
  source: { type: String, enum: ['Manual', 'ICS', 'RTF'], default: 'Manual' },
  completed: { type: Boolean, default: false },

  // Grade as weight achieved: e.g. 8 / 10 = got 8 of the 10% this task is worth.
  // A course's weights add up to (at most) 100.
  gradeAchieved: { type: Number, default: null, min: 0 },
  gradeWeight: { type: Number, default: null, min: 0, max: 100 }
}, { timestamps: true });

// Finds one event that belongs to the given user (null for a bad id or someone else's event)
eventSchema.statics.findOwned = function findOwned(id, userId) {
  if (!mongoose.isValidObjectId(id)) return Promise.resolve(null);
  return this.findOne({ _id: id, userId });
};

const Event = mongoose.model('Event', eventSchema);

module.exports = Event;
module.exports.EVENT_TYPES = EVENT_TYPES;
module.exports.TASK_TYPES = TASK_TYPES;
