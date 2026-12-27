// payment.js
// A demo payment: no money is taken and no payment details are asked for.
// The server creates the payment, confirms it, and only then is the account Premium.
const payButton = document.getElementById('payButton');
const message = document.getElementById('payment-message');

function showResult(text, isGood) {
    message.style.color = isGood ? 'green' : '#b00020';
    message.textContent = text;
}

if (CineSphere.user.isPremium) {
    payButton.disabled = true;
    showResult('You already have Premium. Enjoy!', true);
}

payButton.addEventListener('click', async () => {
    payButton.disabled = true;
    showResult('Activating Premium...', true);
    try {
        const { paymentId } = await CineSphere.api('payments/create', { method: 'POST', body: { planType: 'premium' } });
        const { token } = await CineSphere.api('payments/verify', { method: 'POST', body: { paymentId } });
        CineSphere.setToken(token);
        CineSphere.go('confirmation.html');
    } catch (error) {
        showResult(error.message, false);
        payButton.disabled = false;
    }
});
