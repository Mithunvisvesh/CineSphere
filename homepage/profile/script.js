// profile/script.js
// Account settings. The password is saved by the server; the rest is remembered in this browser for this account.
const user = CineSphere.user;
const element = (id) => document.getElementById(id);

// Saved name -> the form field that shows it
const FIELDS = {
  username: 'username', bio: 'bio', language: 'language', gender: 'gender', movieGenre: 'movieGenre',
  moviePassion: 'moviePassion', twitter: 'twitter', facebook: 'facebook', instagram: 'instagram'
};
const DEFAULTS = { username: user.name || user.email.split('@')[0], language: 'English', moviePassion: '3' };
const profileImg = element('profileImg');
const fileInput = element('profilePic');
const defaultImage = CineSphere.defaultPicture;
let newImage = null; // null: unchanged, '': back to the default

$('.toast').toast({ delay: 3000, autohide: true });
function showSuccessMessage(message) {
  $('#successToastMessage').text(message);
  $('#successToast').toast('show');
}
function showErrorMessage(message) {
  $('#errorToastMessage').text(message);
  $('#errorToast').toast('show');
}

const showPassion = () => {
  const value = Number(element('moviePassion').value);
  element('passionLevel').textContent = '★'.repeat(value) + '☆'.repeat(5 - value);
};
element('moviePassion').addEventListener('input', showPassion);

// Puts the saved values in the form
function fillForm() {
  for (const [name, id] of Object.entries(FIELDS)) element(id).value = CineSphere.saved(name, DEFAULTS[name] ?? '');
  element('currentDob').textContent = user.dob ? new Date(`${user.dob}T00:00`).toLocaleDateString('en-GB') : 'Not known';
  element('currentEmail').textContent = user.email;
  element('currentPhone').textContent = CineSphere.saved('phone', '') || 'Not added';
  profileImg.src = CineSphere.saved('profileImage', '') || defaultImage;
  fileInput.value = '';
  newImage = null;
  showPassion();
}

if (user.role === 'Admin') element('dobGroup').hidden = true; // admins have no date of birth
fillForm();

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;
  const problem = !['image/jpeg', 'image/png', 'image/gif'].includes(file.type) ? 'Only JPG, PNG, or GIF images are allowed'
    : file.size > 800 * 1024 ? 'Image must be smaller than 800KB' : null;
  if (problem) {
    fileInput.value = '';
    return showErrorMessage(problem);
  }
  const reader = new FileReader();
  reader.onload = () => { newImage = reader.result; profileImg.src = newImage; };
  reader.onerror = () => showErrorMessage('Error reading image file');
  reader.readAsDataURL(file);
});
element('rs').addEventListener('click', () => {
  newImage = '';
  profileImg.src = defaultImage;
  fileInput.value = '';
});

element('s1').addEventListener('click', () => {
  const values = Object.fromEntries(Object.entries(FIELDS).map(([name, id]) => [name, element(id).value.trim()]));
  // A name made from the email may not follow the rule; only a new one has to
  if (values.username !== CineSphere.saved('username', DEFAULTS.username) && !/^[a-zA-Z0-9_ ]{3,15}$/.test(values.username)) {
    return showErrorMessage('Username must be 3 to 15 letters, numbers, underscores or spaces');
  }
  try {
    if (newImage !== null) values.profileImage = newImage;
    if (!CineSphere.saveFor(user.email, values)) throw new Error('This browser has no room left. Try a smaller picture.');
    newImage = null;
    showSuccessMessage('All changes saved successfully!');
  } catch (error) {
    showErrorMessage(error.message);
  }
});
element('c1').addEventListener('click', () => {
  fillForm();
  showSuccessMessage('Changes discarded');
});
document.querySelectorAll('.tab-content form').forEach((form) => form.addEventListener('submit', (event) => event.preventDefault()));

element('forgetBtn').addEventListener('click', () => {
  if (!window.confirm('Remove your picture, phone number, watchlist, ratings and other saved details from this browser? This cannot be undone.')) return;
  CineSphere.forgetAccount();
  window.location.reload();
});

// --- Pop-ups ---
function openModal(modalId) {
  element(modalId).showModal();
}
function closeModal(modalId) {
  element(modalId).close();
}
document.querySelectorAll('.modal-custom').forEach((modal) => {
  modal.addEventListener('click', (event) => { if (event.target === modal) modal.close(); });
  modal.addEventListener('close', () => {
    modal.querySelector('form').reset();
    modal.querySelector('.modal-message').textContent = '';
    element('passwordStrength').textContent = '';
  });
});

document.querySelectorAll('.toggle-password').forEach((button) => {
  button.addEventListener('click', () => {
    const input = button.closest('.input-group').querySelector('input');
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    button.querySelector('i').className = isHidden ? 'fa fa-eye-slash' : 'fa fa-eye';
  });
});

element('newPassword').addEventListener('input', (event) => {
  const { message, color } = checkPasswordStrength(event.target.value);
  element('passwordStrength').textContent = message;
  element('passwordStrength').style.color = color;
});

function checkPasswordStrength(password) {
  if (!password) return { message: '', color: '' };
  const strength = [
    password.length >= 8, password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password), /[!@#$%^&*()_+]/.test(password)
  ].filter(Boolean).length;
  if (strength <= 2) return { message: 'Weak password', color: 'red' };
  if (strength <= 3) return { message: 'Moderate password', color: '#a65b00' };
  return { message: 'Strong password', color: 'green' };
}

function showIn(messageId, text, isGood) {
  element(messageId).textContent = text;
  element(messageId).style.color = isGood ? 'green' : 'red';
}

async function handlePasswordSave(event) {
  event.preventDefault();
  const currentPassword = element('currentPassword').value;
  const newPassword = element('newPassword').value;
  if (newPassword !== element('confirmPassword').value) return showIn('passwordMessage', 'Passwords do not match', false);

  const button = element('savePasswordBtn');
  button.disabled = true;
  try {
    await CineSphere.api('session/password', { method: 'PUT', body: { currentPassword, newPassword } });
    closeModal('passwordModal');
    showSuccessMessage('Password changed successfully!');
  } catch (error) {
    showIn('passwordMessage', error.message, false);
  } finally {
    button.disabled = false;
  }
}

function handlePhoneSave(event) {
  event.preventDefault();
  const phone = element('phoneInput').value.trim();
  if (!/^\d{10}$/.test(phone)) return showIn('phoneMessage', 'Phone number must be 10 digits', false);
  if (!CineSphere.save('phone', phone)) return showIn('phoneMessage', 'This browser has no room left to save it', false);
  element('currentPhone').textContent = phone;
  closeModal('phoneModal');
  showSuccessMessage('Phone number saved!');
}
