/**
 * routes/authRoutes.js
 * Public pages: landing page, registration, login, logout,
 * and "forgot password" (reset with a security question).
 */
const express = require('express');
const User = require('../models/User');
const { SECURITY_QUESTIONS } = require('../models/User');
const { hashPassword, verifyPassword } = require('../utils/password');
const {
  validateRegistration, validateLogin, validateNewPassword, normalizeAnswer
} = require('../utils/validators');
const { redirectIfLoggedIn } = require('../middleware/auth');

const router = express.Router();

// Logs a user in by storing their id in a fresh session
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user._id.toString();
      req.session.username = user.username;
      resolve();
    });
  });
}

// Finds a user by username OR email (emails are stored in lower case)
function findByIdentifier(identifier) {
  return User.findOne({ $or: [{ username: identifier }, { email: identifier.toLowerCase() }] });
}

// ----- GET / : public landing page -----
router.get('/', redirectIfLoggedIn, (req, res) => {
  res.render('index', { title: 'Welcome' });
});

// ----- GET /register -----
router.get('/register', redirectIfLoggedIn, (req, res) => {
  res.render('register', {
    title: 'Create an account', errors: {}, values: {}, securityQuestions: SECURITY_QUESTIONS
  });
});

// ----- POST /register -----
router.post('/register', redirectIfLoggedIn, async (req, res) => {
  const {
    username = '', email = '', password = '', confirmPassword = '',
    securityQuestion = '', securityAnswer = ''
  } = req.body;
  const values = { username: username.trim(), email: email.trim().toLowerCase(), securityQuestion };
  let errors = validateRegistration({
    username, email, password, confirmPassword, securityQuestion, securityAnswer
  });

  // Only once the form is valid: is the username or email already taken?
  if (Object.keys(errors).length === 0) {
    errors = await User.findTakenFields(values.username, values.email);
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).render('register', {
      title: 'Create an account', errors, values, securityQuestions: SECURITY_QUESTIONS
    });
  }

  const passwordHash = await hashPassword(password);
  // The answer is hashed exactly like a password (after normalising case/spaces)
  const securityAnswerHash = await hashPassword(normalizeAnswer(securityAnswer));
  const user = await User.create({
    username: values.username,
    email: values.email,
    passwordHash,
    securityQuestion,
    securityAnswerHash
  });

  await startSession(req, user);
  req.session.flash = { type: 'success', text: `Welcome, ${user.username}! Your account is ready.` };
  res.redirect('/dashboard');
});

// ----- GET /login -----
router.get('/login', redirectIfLoggedIn, (req, res) => {
  res.render('login', { title: 'Log in', errors: {}, values: {} });
});

// ----- POST /login : accepts username OR email -----
router.post('/login', redirectIfLoggedIn, async (req, res) => {
  const { identifier = '', password = '' } = req.body;
  const values = { identifier: identifier.trim() };
  const errors = validateLogin({ identifier, password });

  if (Object.keys(errors).length > 0) {
    return res.status(400).render('login', { title: 'Log in', errors, values });
  }

  const user = await findByIdentifier(values.identifier);
  const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;

  if (!passwordOk) {
    // Same message either way so attackers can't tell which accounts exist
    errors.form = 'Incorrect username/email or password.';
    return res.status(401).render('login', { title: 'Log in', errors, values });
  }

  await startSession(req, user);
  req.session.flash = { type: 'success', text: `Welcome back, ${user.username}!` };
  res.redirect('/dashboard');
});

// ===================================================================
// Forgot password (2 steps):
//   1. /forgot-password         -> user enters username or email
//   2. /forgot-password/verify  -> user answers their security question
//                                  and chooses a new password
// The user being reset is remembered in the session (resetUserId).
// ===================================================================

// ----- GET /forgot-password -----
router.get('/forgot-password', redirectIfLoggedIn, (req, res) => {
  delete req.session.resetUserId;
  res.render('forgot-password', { title: 'Forgot password', errors: {}, values: {} });
});

// ----- POST /forgot-password : find the account -----
router.post('/forgot-password', redirectIfLoggedIn, async (req, res) => {
  const identifier = (req.body.identifier || '').trim();
  const values = { identifier };
  const errors = {};

  if (!identifier) {
    errors.identifier = 'Please enter your username or email.';
    return res.status(400).render('forgot-password', { title: 'Forgot password', errors, values });
  }

  const user = await findByIdentifier(identifier);

  if (!user || !user.securityQuestion || !user.securityAnswerHash) {
    errors.form = 'We could not find an account with a security question for that username or email.';
    return res.status(404).render('forgot-password', { title: 'Forgot password', errors, values });
  }

  req.session.resetUserId = user._id.toString();
  res.redirect('/forgot-password/verify');
});

// Loads the user being reset (or null if the reset was not started)
async function findResetUser(req) {
  if (!req.session.resetUserId) return null;
  return User.findById(req.session.resetUserId);
}

function renderVerify(res, user, errors, status = 200) {
  res.status(status).render('reset-password', {
    title: 'Reset password',
    question: user.securityQuestion,
    username: user.username,
    errors
  });
}

// ----- GET /forgot-password/verify : show the security question -----
router.get('/forgot-password/verify', redirectIfLoggedIn, async (req, res) => {
  const user = await findResetUser(req);
  if (!user) {
    req.session.flash = { type: 'error', text: 'Please enter your username or email first.' };
    return res.redirect('/forgot-password');
  }
  renderVerify(res, user, {});
});

// ----- POST /forgot-password/verify : check the answer and set the new password -----
router.post('/forgot-password/verify', redirectIfLoggedIn, async (req, res) => {
  const user = await findResetUser(req);
  if (!user) {
    req.session.flash = { type: 'error', text: 'Your reset session expired. Please start again.' };
    return res.redirect('/forgot-password');
  }

  const { securityAnswer = '', password = '', confirmPassword = '' } = req.body;
  const errors = validateNewPassword({ password, confirmPassword });
  if (!securityAnswer.trim()) errors.securityAnswer = 'Please answer your security question.';
  if (Object.keys(errors).length > 0) {
    return renderVerify(res, user, errors, 400);
  }

  const answerOk = await verifyPassword(normalizeAnswer(securityAnswer), user.securityAnswerHash);
  if (!answerOk) {
    return renderVerify(res, user, { securityAnswer: 'That answer is not correct.' }, 401);
  }

  user.passwordHash = await hashPassword(password);
  await user.save();

  delete req.session.resetUserId;
  req.session.flash = { type: 'success', text: 'Your password was reset. You can log in now.' };
  res.redirect('/login');
});

// ----- POST /logout -----
router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

module.exports = router;
