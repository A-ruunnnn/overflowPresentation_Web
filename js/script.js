const form = document.getElementById("signin-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const statusEl = document.getElementById("form-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  statusEl.className = "form-status";

  if (!email || !password) {
    statusEl.textContent = "Please enter both your email and password.";
    statusEl.classList.add("form-status--error");
    return;
  }

  if (!emailInput.checkValidity()) {
    statusEl.textContent = "Please enter a valid email address.";
    statusEl.classList.add("form-status--error");
    emailInput.focus();
    return;
  }

  statusEl.textContent = `Signing in as ${email}…`;
  statusEl.classList.add("form-status--success");
});
