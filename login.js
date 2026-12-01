(function () {
  "use strict";

  const loginForm = document.getElementById("login-form");
  const loginUsername = document.getElementById("login-username");
  const loginPassword = document.getElementById("login-password");
  const rememberMe = document.getElementById("remember-me");
  const passwordToggleBtn = document.getElementById("password-toggle-btn");
  const eyeShow = document.querySelector(".eye-show");
  const eyeHide = document.querySelector(".eye-hide");
  const submitBtn = document.getElementById("submit-btn");
  const btnText = document.querySelector(".btn-text");
  const btnSpinner = document.querySelector(".btn-spinner");
  const loginAlert = document.getElementById("login-alert");
  const alertText = document.getElementById("alert-text");
  const activeSessionBanner = document.getElementById("active-session-banner");
  const activeSessionUser = document.getElementById("active-session-user");

  let csrfToken = "";

  // Show / Hide password toggle
  if (passwordToggleBtn && loginPassword) {
    passwordToggleBtn.addEventListener("click", () => {
      const isPassword = loginPassword.type === "password";
      loginPassword.type = isPassword ? "text" : "password";
      if (eyeShow && eyeHide) {
        eyeShow.hidden = isPassword;
        eyeHide.hidden = !isPassword;
      }
      passwordToggleBtn.setAttribute(
        "aria-label",
        isPassword ? "Hide password" : "Show password"
      );
    });
  }

  function showAlert(message, type = "error") {
    if (!loginAlert || !alertText) return;
    alertText.textContent = message;
    loginAlert.className = `login-alert is-${type}`;
    loginAlert.hidden = false;
  }

  function clearAlert() {
    if (!loginAlert) return;
    loginAlert.hidden = true;
  }

  function setLoading(loading) {
    if (!submitBtn) return;
    submitBtn.disabled = loading;
    if (btnSpinner) btnSpinner.hidden = !loading;
    if (btnText) {
      btnText.textContent = loading ? "Authenticating..." : "Sign In to Operations Portal";
    }
  }

  // Session probe: fetches CSRF token and checks if already authenticated
  async function probeSession() {
    try {
      const res = await fetch("admin-api.php?action=session", {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      const data = await res.json();
      if (data && data.csrf_token) {
        csrfToken = data.csrf_token;
      }
      if (data && data.ok && data.authenticated) {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get("redirect") === "auto") {
          window.location.replace("admin.html");
          return;
        }
        if (activeSessionBanner) {
          if (activeSessionUser && data.admin) {
            activeSessionUser.textContent = `${data.admin.full_name || data.admin.username} (${data.admin.role || "Administrator"})`;
          }
          activeSessionBanner.hidden = false;
        }
      }
    } catch {
      // Ignore network failure on probe, allow manual sign-in
    }
  }

  const initialSession = probeSession();

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearAlert();

      const username = loginUsername ? loginUsername.value.trim() : "";
      const password = loginPassword ? loginPassword.value : "";

      if (!username) {
        showAlert("Please enter your administrator username.");
        if (loginUsername) loginUsername.focus();
        return;
      }
      if (!password) {
        showAlert("Please enter your password.");
        if (loginPassword) loginPassword.focus();
        return;
      }

      setLoading(true);

      try {
        await initialSession;
        if (!csrfToken) await probeSession();
        if (!csrfToken) throw new Error("Could not start a secure session.");
        const res = await fetch("admin-api.php?action=login", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": csrfToken,
            Accept: "application/json",
          },
          body: JSON.stringify({
            username,
            password,
            remember: Boolean(rememberMe?.checked),
            csrf_token: csrfToken,
          }),
        });

        const data = await res.json();

        if (res.ok && data.ok) {
          showAlert("Access granted. Loading Operations Portal...", "success");
          setTimeout(() => {
            window.location.replace("admin.html");
          }, 350);
        } else {
          if (res.status === 403) csrfToken = "";
          showAlert(data.error || "Invalid administrator credentials. Please check your username and password.");
          if (loginPassword) {
            loginPassword.focus();
            loginPassword.select();
          }
        }
      } catch (err) {
        showAlert("Unable to connect to the operations portal. Please try again.");
      } finally {
        setLoading(false);
      }
    });
  }
})();
