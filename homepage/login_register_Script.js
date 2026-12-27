// Login and registration. The back end checks everything again and decides the role.

function showMessage(text, isGood = false) {
    const message = document.getElementById("toggleText");
    message.style.color = isGood ? "green" : "red";
    message.textContent = text;
}

// Runs a form's work once at a time, showing what went wrong
async function submitForm(event, work) {
    event.preventDefault();
    const button = event.target.querySelector("button[type=submit]");
    button.disabled = true;
    try {
        await work();
    } catch (error) {
        showMessage(error.message);
        button.disabled = false;
    }
}

function login(event) {
    return submitForm(event, async () => {
        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;
        if (!email || !password) throw new Error("Please fill in all fields.");

        const { token } = await CineSphere.api("session", { method: "POST", body: { email, password } });
        CineSphere.setToken(token);
        showMessage("Login successful !", true);
        CineSphere.go("main.html");
    });
}

function register(event) {
    return submitForm(event, async () => {
        const username = document.getElementById("register-username").value.trim();
        const email = document.getElementById("register-email").value.trim();
        const dob = document.getElementById("register-date").value;
        const password = document.getElementById("register-password").value;
        const confirmPassword = document.getElementById("confirm-password").value;
        const plan = document.getElementById("register-plan").value;

        const usernameRegex = /^[a-zA-Z0-9_ ]{3,15}$/; // Allows letters, numbers, underscores, and spaces

        if (!username || !email || !dob || !password || !confirmPassword || !plan) {
            throw new Error("Please fill in all fields.");
        }
        if (!usernameRegex.test(username)) {
            throw new Error("Username must be 3 to 15 letters, numbers, underscores or spaces.");
        }
        if (password !== confirmPassword) throw new Error("Passwords do not match!");

        const { token, account } = await CineSphere.api("consumers/register", { method: "POST", body: { email, password, dob } });
        CineSphere.setToken(token);
        CineSphere.saveFor(account.email, { username });

        const isPremium = plan === "Premium";
        showMessage(isPremium ? "Registered! Directing to payment page!" : "Registered successfully!", true);
        CineSphere.go(isPremium ? "payment.html" : "main.html");
    });
}

// Coming back with the Back button can bring the page back with its button still off
window.addEventListener("pageshow", () => {
    document.querySelector("button[type=submit]").disabled = false;
});

window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("login-form")?.addEventListener("submit", login);
    document.getElementById("register-form")?.addEventListener("submit", register);

    // Between 3 and 70 years old, as the back end requires
    const dobInput = document.getElementById("register-date");
    if (!dobInput) return;

    // The plan chosen on the home page
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (["Freemium", "Premium"].includes(plan)) document.getElementById("register-plan").value = plan;

    const today = new Date();
    const day = (yearsAgo, daysLater = 0) => {
        const date = new Date(today.getFullYear() - yearsAgo, today.getMonth(), today.getDate() + daysLater);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    };
    dobInput.max = day(3);
    dobInput.min = day(71, 1);
});
