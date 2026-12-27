// backend/validate.js
// Checks on what users send. Each function returns an error message, or null.

// Emails are stored and looked up in one spelling.
const cleanEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

// Plain letters, digits and signs only. To MySQL "ádmin" and "admin" are one email, so
// accents and invisible characters would be a way to pose as another account.
const EMAIL = /^[!-?A-~]+@[!-\-/-?A-~]+(\.[!-\-/-?A-~]+)+$/;

// Length first: nothing else may run on a very long text. Lowercase can be longer
// than what was typed ("İ"), so the cleaned email has to fit as well.
function emailError(email) {
  const isValid = typeof email === 'string'
    && email.length <= 255
    && cleanEmail(email).length <= 255
    && EMAIL.test(cleanEmail(email));
  return isValid ? null : 'Enter a valid email address';
}

// The same rule as the forms in homepage/. bcrypt reads only the first 72 characters.
function passwordError(password) {
  if (typeof password !== 'string'
    || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+])[A-Za-z\d!@#$%^&*()_+]{8,72}$/.test(password)) {
    return 'Password must be 8 to 72 characters, with an uppercase letter, a lowercase letter, a number and one of !@#$%^&*()_+';
  }
  return null;
}

// Whole years from a 'YYYY-MM-DD' birthday to today, or null if it is not a real date.
function ageOn(dob, today = new Date()) {
  const parts = typeof dob === 'string' && dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  const hadBirthday = today.getMonth() > month - 1
    || (today.getMonth() === month - 1 && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

function dobError(dob) {
  const age = ageOn(dob);
  if (age === null) return 'Enter a valid date of birth';
  if (age < 3 || age > 70) return 'Your age must be between 3 and 70 years';
  return null;
}

module.exports = { cleanEmail, emailError, passwordError, ageOn, dobError };
