/**
 * models/User.js
 * A registered user. Passwords and security answers are never stored in plain text — only "salt:hash".
 */
const mongoose = require('mongoose');

// Questions a user can pick at sign-up (used by "Forgot password")
const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  'What city were you born in?',
  'What was the name of your elementary school?',
  'What is your favourite book?',
  'What was the make of your first car?',
  "What is your mother's maiden name?"
];

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: true
  },

  // ----- Optional profile details (editable on /profile) -----
  fullName: { type: String, trim: true, default: '', maxlength: 60 },
  program: { type: String, trim: true, default: '', maxlength: 80 },

  // ----- Password recovery -----
  securityQuestion: { type: String, enum: [...SECURITY_QUESTIONS, ''], default: '' },
  securityAnswerHash: { type: String, default: '' },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

/**
 * Checks whether a username or email is already used by another account
 * (exceptId = the user's own id when editing a profile).
 * Returns { username?, email? } error messages — empty when both are free.
 */
userSchema.statics.findTakenFields = async function findTakenFields(username, email, exceptId) {
  const filter = { $or: [{ username }, { email }] };
  if (exceptId) filter._id = { $ne: exceptId };
  const taken = await this.findOne(filter).lean();

  const errors = {};
  if (taken && taken.username === username) errors.username = 'That username is already taken.';
  if (taken && taken.email === email) errors.email = 'An account with that email already exists.';
  return errors;
};

module.exports = mongoose.model('User', userSchema);
module.exports.SECURITY_QUESTIONS = SECURITY_QUESTIONS;
