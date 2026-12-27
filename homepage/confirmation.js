// confirmation.js
// Only shows what the server says. Without Premium there is nothing to confirm.
if (CineSphere.user.isPremium) {
    document.getElementById('billing-date').textContent = new Date().toLocaleDateString('en-GB'); // DD/MM/YYYY
} else {
    window.location.replace('payment.html');
}
