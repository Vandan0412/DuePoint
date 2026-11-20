/**
 * public/js/validation.js
 * Client-side form validation using only JavaScript + DOM manipulation
 * (no HTML5 validation attributes — every form has `novalidate`).
 * This is an ES6 module: validateForm and clearFormErrors are exported for other scripts.
 *
 * How it works:
 *   - Any <form data-validate> is checked when submitted.
 *   - Each field lists its rules in a data-rules attribute, separated by "|":
 *       data-rules="required|email"   data-rules="required|min:8"
 *       data-rules="required|match:password"   data-rules="date"   data-rules="time"
 *       data-rules="number|maxValue:100"   data-rules="number|notAbove:gradeWeight"
 *   - Errors are inserted right below the field with role="alert" so screen readers announce them.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// True only for real calendar dates in 'YYYY-MM-DD' format (rejects 2026-02-30)
function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

/**
 * Each rule receives (value, argument, field, form) and returns an error
 * message, or an empty string when the value is valid.
 * Optional fields (no "required" rule) are skipped while empty.
 */
const rules = {
  required(value, arg, field) {
    return value.trim() === '' ? `${field.dataset.label} is required.` : '';
  },
  email(value) {
    return EMAIL_PATTERN.test(value.trim()) ? '' : 'Please enter a valid email address (e.g. name@example.com).';
  },
  username(value) {
    return USERNAME_PATTERN.test(value.trim())
      ? ''
      : 'Username must be 3–30 characters: letters, numbers or underscores only.';
  },
  min(value, arg, field) {
    return value.length >= Number(arg) ? '' : `${field.dataset.label} must be at least ${arg} characters.`;
  },
  max(value, arg, field) {
    return value.trim().length <= Number(arg) ? '' : `${field.dataset.label} must be ${arg} characters or fewer.`;
  },
  match(value, otherName, field, form) {
    const otherField = form.elements[otherName];
    return otherField && value === otherField.value ? '' : 'Passwords do not match.';
  },
  date(value) {
    return isValidDate(value.trim()) ? '' : 'Please enter a valid date (YYYY-MM-DD).';
  },
  time(value) {
    return TIME_PATTERN.test(value.trim()) ? '' : 'Please enter a valid time (HH:MM, 24-hour).';
  },
  // A number that is 0 or more, e.g. 18 or 17.5
  number(value, arg, field) {
    return /^\d+(\.\d+)?$/.test(value.trim()) ? '' : `${field.dataset.label} must be a number (0 or more).`;
  },
  // maxValue:100 -> the number can not be above 100
  maxValue(value, arg, field) {
    return Number(value) <= Number(arg) ? '' : `${field.dataset.label} can not be more than ${arg}.`;
  },
  // notAbove:gradeWeight -> can not be bigger than the other field's number
  notAbove(value, otherName, field, form) {
    const other = form.elements[otherName];
    if (!other || other.value.trim() === '') return `Also enter the ${other ? other.dataset.label.toLowerCase() : 'total'}.`;
    return Number(value) <= Number(other.value)
      ? ''
      : `${field.dataset.label} can not be more than the ${other.dataset.label.toLowerCase()}.`;
  }
};

// Returns the error id for a field, e.g. "email-error"
function errorIdFor(field) {
  return `${field.id}-error`;
}

// Shows (or replaces) the error message below a field
function showError(field, message) {
  clearError(field);
  const error = document.createElement('p');
  error.className = 'field-error';
  error.id = errorIdFor(field);
  error.setAttribute('role', 'alert');
  error.textContent = message;

  // Put the message after the hint (if any) so it sits right under the input
  const hint = field.parentElement.querySelector('.field-hint');
  (hint || field).insertAdjacentElement('afterend', error);

  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', error.id);
  field.closest('.form-field')?.classList.add('has-error');
}

// Removes any error message from a field
function clearError(field) {
  const existing = document.getElementById(errorIdFor(field));
  if (existing) existing.remove();
  field.removeAttribute('aria-invalid');
  field.removeAttribute('aria-describedby');
  field.closest('.form-field')?.classList.remove('has-error');
}

/**
 * Validates one field against its data-rules.
 * Returns true if valid. Stops at the first failing rule.
 */
function validateField(field) {
  const ruleList = (field.dataset.rules || '').split('|').filter(Boolean);
  const value = field.value || '';
  const isRequired = ruleList.includes('required');

  // Empty optional fields are always fine
  if (!isRequired && value.trim() === '') {
    clearError(field);
    return true;
  }

  for (const ruleText of ruleList) {
    const [ruleName, argument] = ruleText.split(':');
    const check = rules[ruleName];
    if (!check) continue;

    const message = check(value, argument, field, field.form);
    if (message) {
      showError(field, message);
      return false;
    }
  }
  clearError(field);
  return true;
}

// Validates every rule-bearing field in a form; returns true if all are valid
export function validateForm(form) {
  const fields = Array.from(form.querySelectorAll('[data-rules]'));
  let firstInvalid = null;

  for (const field of fields) {
    const isValid = validateField(field);
    if (!isValid && !firstInvalid) firstInvalid = field;
  }

  if (firstInvalid) firstInvalid.focus();
  return firstInvalid === null;
}

// Clears all error messages in a form (used when the edit dialog re-opens)
export function clearFormErrors(form) {
  form.querySelectorAll('[data-rules]').forEach(clearError);
}

// Wire up every form that opts in with data-validate
document.querySelectorAll('form[data-validate]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (!validateForm(form)) {
      event.preventDefault();
    }
  });

  // Live feedback: once a field has an error, re-check it as the user types
  form.addEventListener('input', (event) => {
    const field = event.target;
    if (field.dataset.rules && field.getAttribute('aria-invalid') === 'true') {
      validateField(field);
    }
  });

  // Check a field when the user leaves it (only if they typed something)
  form.addEventListener('focusout', (event) => {
    const field = event.target;
    if (field.dataset.rules && field.value.trim() !== '') {
      validateField(field);
    }
  });
});
