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
  const isFilePreview = window.location.protocol === "file:";

  let csrfToken = "";
  let invalidField = null;

  // Show / Hide password toggle
  if (passwordToggleBtn && loginPassword) {
    passwordToggleBtn.addEventListener("click", () => {
      const isPassword = loginPassword.type === "password";
      loginPassword.type = isPassword ? "text" : "password";
      eyeShow?.toggleAttribute("hidden", isPassword);
      eyeHide?.toggleAttribute("hidden", !isPassword);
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
    invalidField?.removeAttribute("aria-invalid");
    invalidField?.removeAttribute("aria-describedby");
    invalidField = null;
    if (loginAlert) loginAlert.hidden = true;
  }

  function showFieldError(field, message) {
    showAlert(message);
    invalidField = field;
    field?.setAttribute("aria-invalid", "true");
    field?.setAttribute("aria-describedby", "alert-text");
    field?.focus();
  }

  function setLoading(loading) {
    if (!submitBtn) return;
    submitBtn.disabled = loading;
    submitBtn.setAttribute("aria-busy", String(loading));
    if (btnSpinner) btnSpinner.hidden = !loading;
    if (btnText) {
      btnText.textContent = loading ? "Signing in…" : "Sign in";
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

  const initialSession = isFilePreview ? Promise.resolve() : probeSession();

  for (const field of [loginUsername, loginPassword]) {
    field?.addEventListener("input", () => {
      if (!invalidField || invalidField === field) clearAlert();
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitBtn?.disabled) return;
      clearAlert();

      const username = loginUsername ? loginUsername.value.trim() : "";
      const password = loginPassword ? loginPassword.value : "";

      if (!username) {
        showFieldError(loginUsername, "Enter your username.");
        return;
      }
      if (!password) {
        showFieldError(loginPassword, "Enter your password.");
        return;
      }
      if (isFilePreview) {
        showAlert("Open this page through the hotel’s web server to sign in.");
        return;
      }

      setLoading(true);
      let signedIn = false;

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
          signedIn = true;
          showAlert("Signed in. Opening your dashboard…", "success");
          window.location.replace("admin.html");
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
        if (!signedIn) setLoading(false);
      }
    });
  }
})();
