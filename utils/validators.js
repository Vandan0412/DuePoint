/**
 * utils/validators.js
 * Server-side validation. The browser validates too (public/js/validation.js),
 * but the server must never trust the client, so every form is checked again here.
 * Each function returns an object of { fieldName: 'error message' } — empty means valid.
 */
const { EVENT_TYPES } = require('../models/Event');
const { SECURITY_QUESTIONS } = require('../models/User');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// True only for real calendar dates in 'YYYY-MM-DD' form (rejects 2026-02-30)
function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

// Sign-up = account details + password + security question (the same rules as the profile forms)
function validateRegistration(form) {
  return {
    ...validateProfile(form),
    ...validateNewPassword(form),
    ...validateSecurityQuestion(form)
  };
}

// Security answers are compared case-insensitively with extra spaces removed
function normalizeAnswer(answer = '') {
  return String(answer).trim().toLowerCase().replace(/\s+/g, ' ');
}

function validateSecurityQuestion({ securityQuestion = '', securityAnswer = '' }) {
  const errors = {};
  if (!SECURITY_QUESTIONS.includes(securityQuestion)) {
    errors.securityQuestion = 'Please choose a security question.';
  }
  const answer = normalizeAnswer(securityAnswer);
  if (answer.length < 2) {
    errors.securityAnswer = 'Your answer must be at least 2 characters.';
  } else if (answer.length > 100) {
    errors.securityAnswer = 'Your answer must be 100 characters or fewer.';
  }
  return errors;
}

function validateNewPassword({ password = '', confirmPassword = '' }) {
  const errors = {};
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

function validateProfile({ username = '', email = '', fullName = '', program = '' }) {
  const errors = {};
  if (!USERNAME_PATTERN.test(username.trim())) {
    errors.username = 'Username must be 3–30 letters, numbers or underscores.';
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }
  if (fullName.trim().length > 60) errors.fullName = 'Full name must be 60 characters or fewer.';
  if (program.trim().length > 80) errors.program = 'Program must be 80 characters or fewer.';
  return errors;
}

function validateLogin({ identifier = '', password = '' }) {
  const errors = {};
  if (!identifier.trim()) errors.identifier = 'Please enter your username or email.';
  if (!password) errors.password = 'Please enter your password.';
  return errors;
}

function validateEvent({ title = '', courseCode = '', type = '', date = '', time = '' }) {
  const errors = {};
  if (!title.trim()) errors.title = 'Title is required.';
  else if (title.trim().length > 120) errors.title = 'Title must be 120 characters or fewer.';
  if (courseCode.trim().length > 20) errors.courseCode = 'Course code must be 20 characters or fewer.';
  if (!EVENT_TYPES.includes(type)) errors.type = 'Please choose a valid type.';
  if (!isValidDateString(date)) errors.date = 'Please enter a valid date (YYYY-MM-DD).';
  if (time && !TIME_PATTERN.test(time)) errors.time = 'Time must be in HH:MM (24-hour) format.';
  return errors;
}

/**
 * Grade form: "weight achieved" as achieved / weight, e.g. 8 / 10
 * (got 8 of the 10% the task is worth). Both empty = clear the grade.
 * Returns { errors, values } where values holds numbers or null.
 */
function validateGrade({ gradeAchieved = '', gradeWeight = '' }) {
  const errors = {};
  const toNumber = (text) => (String(text).trim() === '' ? null : Number(String(text).trim()));
  const values = { gradeAchieved: toNumber(gradeAchieved), gradeWeight: toNumber(gradeWeight) };
  const isBad = (value) => value !== null && (!Number.isFinite(value) || value < 0);

  if (isBad(values.gradeAchieved)) {
    errors.gradeAchieved = 'Achieved must be a number (0 or more).';
  } else if (isBad(values.gradeWeight) || values.gradeWeight === 0 || values.gradeWeight > 100) {
    errors.gradeWeight = 'Weight must be more than 0 and at most 100.';
  } else if ((values.gradeAchieved === null) !== (values.gradeWeight === null)) {
    errors.gradeWeight = 'Enter both numbers: what you achieved / what the task is worth.';
  } else if (values.gradeAchieved > values.gradeWeight) {
    errors.gradeAchieved = 'You can not achieve more than the task is worth.';
  }
  return { errors, values };
}

module.exports = {
  validateGrade,
  validateRegistration,
  validateLogin,
  validateEvent,
  validateSecurityQuestion,
  validateNewPassword,
  validateProfile,
  normalizeAnswer
};
