/**
 * routes/profileRoutes.js
 * The logged-in user's profile page. Separate forms:
 *   POST /profile           -> username, email, full name, program
 *   POST /profile/password  -> change password (needs current password)
 *   POST /profile/security  -> change security question (needs current password)
 *   POST /profile/delete    -> delete the account and all of its events (needs password)
 * (Together with sign-up, this gives full CRUD on a user's profile.)
 */
const express = require('express');
const User = require('../models/User');
const Event = require('../models/Event');
const { SECURITY_QUESTIONS } = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../utils/password');
const {
  validateProfile, validateNewPassword, validateSecurityQuestion, normalizeAnswer
} = require('../utils/validators');

const router = express.Router();

router.use('/profile', requireAuth);

// Error message for a missing or wrong current password ('' when it is correct)
async function currentPasswordError(user, password) {
  if (!password) return 'Please enter your current password.';
  return (await verifyPassword(password, user.passwordHash)) ? '' : 'Your current password is incorrect.';
}

// Renders the profile page. `overrides` holds the errors/values of the form that failed.
async function renderProfile(req, res, overrides = {}, status = 200) {
  const user = await User.findById(req.session.userId).lean();
  if (!user) {
    // Account was removed while logged in
    return req.session.destroy(() => res.redirect('/login'));
  }

  const [eventCount, courseCodes] = await Promise.all([
    Event.countDocuments({ userId: user._id }),
    Event.distinct('courseCode', { userId: user._id })
  ]);

  res.status(status).render('profile', {
    title: 'Your profile',
    user,
    stats: {
      eventCount,
      courseCount: courseCodes.filter((code) => code !== 'GENERAL').length,
      memberSince: user.createdAt
        ? new Date(user.createdAt).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' })
        : ''
    },
    securityQuestions: SECURITY_QUESTIONS,
    detailsValues: user,
    detailsErrors: {},
    passwordErrors: {},
    securityValues: { securityQuestion: user.securityQuestion },
    securityErrors: {},
    deleteErrors: {},
    ...overrides
  });
}

// Saves a success message and reloads the profile page
function backToProfile(req, res, text) {
  req.session.flash = { type: 'success', text };
  res.redirect('/profile');
}

// ----- GET /profile -----
router.get('/profile', async (req, res) => {
  await renderProfile(req, res);
});

// ----- POST /profile : update account details -----
router.post('/profile', async (req, res) => {
  const values = {
    username: (req.body.username || '').trim(),
    email: (req.body.email || '').trim().toLowerCase(),
    fullName: (req.body.fullName || '').trim(),
    program: (req.body.program || '').trim()
  };
  let errors = validateProfile(values);

  // Username and email must stay unique (ignoring the user's own record)
  if (Object.keys(errors).length === 0) {
    errors = await User.findTakenFields(values.username, values.email, req.session.userId);
  }

  if (Object.keys(errors).length > 0) {
    return renderProfile(req, res, { detailsValues: values, detailsErrors: errors }, 400);
  }

  await User.updateOne({ _id: req.session.userId }, values, { runValidators: true });
  req.session.username = values.username; // keep the header/sidebar name in sync
  backToProfile(req, res, 'Your profile was updated.');
});

// ----- POST /profile/password : change password -----
router.post('/profile/password', async (req, res) => {
  const { currentPassword = '', newPassword = '', confirmNewPassword = '' } = req.body;
  const user = await User.findById(req.session.userId);

  const checked = validateNewPassword({ password: newPassword, confirmPassword: confirmNewPassword });
  const errors = {};
  if (checked.password) errors.newPassword = checked.password;
  if (checked.confirmPassword) errors.confirmNewPassword = checked.confirmPassword;
  const passwordError = await currentPasswordError(user, currentPassword);
  if (passwordError) errors.currentPassword = passwordError;

  if (Object.keys(errors).length > 0) {
    return renderProfile(req, res, { passwordErrors: errors }, 400);
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  backToProfile(req, res, 'Your password was changed.');
});

// ----- POST /profile/security : change security question & answer -----
router.post('/profile/security', async (req, res) => {
  const { currentPassword = '', securityQuestion = '', securityAnswer = '' } = req.body;
  const user = await User.findById(req.session.userId);

  const errors = validateSecurityQuestion({ securityQuestion, securityAnswer });
  const passwordError = await currentPasswordError(user, currentPassword);
  if (passwordError) errors.currentPassword = passwordError;

  if (Object.keys(errors).length > 0) {
    return renderProfile(req, res, { securityValues: { securityQuestion }, securityErrors: errors }, 400);
  }

  user.securityQuestion = securityQuestion;
  user.securityAnswerHash = await hashPassword(normalizeAnswer(securityAnswer));
  await user.save();
  backToProfile(req, res, 'Your security question was updated.');
});

// ----- POST /profile/delete : delete the account and everything in it -----
router.post('/profile/delete', async (req, res, next) => {
  const user = await User.findById(req.session.userId);

  const passwordError = await currentPasswordError(user, (req.body || {}).currentPassword);
  if (passwordError) {
    return renderProfile(req, res, { deleteErrors: { currentPassword: passwordError } }, 400);
  }

  // Remove all of the user's events first, then the account itself
  await Event.deleteMany({ userId: user._id });
  await User.deleteOne({ _id: user._id });

  // Start a fresh, logged-out session so the goodbye message can still be shown
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.flash = { type: 'success', text: `The account "${user.username}" and all of its data were deleted.` };
    res.redirect('/');
  });
});

module.exports = router;
