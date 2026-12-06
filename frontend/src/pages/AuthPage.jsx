import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import Toast from "../components/Toast";

const oauthErrorMessages = {
  google_not_configured: "Google sign-in is not configured yet. Please use email and password.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state_invalid: "Google sign-in could not be verified. Please try again.",
  google_email_unverified: "Use a Google account with a verified email address.",
  account_inactive: "Your account is inactive.",
  google_failed: "Google sign-in could not be completed. Please try again.",
};

function getOAuthError() {
  const oauthError = new URLSearchParams(window.location.search).get("oauthError");
  return oauthError
    ? oauthErrorMessages[oauthError] || oauthErrorMessages.google_failed
    : "";
}

export default function AuthPage({ mode }) {
  const registering = mode === "register";
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "customer" });
  const [error, setError] = useState(getOAuthError);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function signInWithGoogle() {
    setError("");
    setGoogleBusy(true);
    sessionStorage.setItem(
      "sahulat_google_return_to",
      location.state?.from || ""
    );

    const googleUrl = new URL(`${api.defaults.baseURL}/auth/google`);
    googleUrl.searchParams.set("mode", registering ? "register" : "login");
    if (registering) {
      googleUrl.searchParams.set("role", form.role);
    }
    window.location.assign(googleUrl.toString());
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = registering
        ? await register(form)
        : await login(form.email, form.password);
      const fallback = user.role === "provider"
        ? "/provider"
        : user.role === "admin"
          ? "/admin"
          : "/account";
      navigate(location.state?.from || fallback, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to continue");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <Toast message={error} onClose={() => setError("")} />
      <div className="auth-art">
        <div className="auth-art-copy">
          <span className="eyebrow light">YOUR HOME, OUR PRIORITY</span>
          <h1>Good help,<br />right when it matters.</h1>
          <p>Book trusted local services and keep every job moving.</p>
        </div>
      </div>
      <div className="auth-panel">
        <form className="auth-form" onSubmit={submit}>
          <span className="eyebrow">{registering ? "CREATE ACCOUNT" : "WELCOME BACK"}</span>
          <h2>{registering ? "Join Sahulat" : "Sign in"}</h2>
          {registering && (
            <label>Full name
              <input name="name" value={form.name} onChange={update} required />
            </label>
          )}
          <label>Email address
            <input name="email" type="email" value={form.email} onChange={update} required />
          </label>
          <label>Password
            <input name="password" type="password" minLength={8} value={form.password} onChange={update} required />
          </label>
          {registering && (
            <fieldset>
              <legend>I want to</legend>
              <div className="role-options">
                {["customer", "provider"].map((role) => (
                  <label key={role} className={form.role === role ? "selected" : ""}>
                    <input type="radio" name="role" value={role} checked={form.role === role} onChange={update} />
                    {role === "customer" ? "Book services" : "Offer services"}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <button className="button full" disabled={busy || googleBusy}>{busy ? "Please wait..." : registering ? "Create account" : "Sign in"}</button>
          <div className="auth-divider"><span>OR</span></div>
          <button
            className="google-button"
            type="button"
            onClick={signInWithGoogle}
            disabled={busy || googleBusy}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.75 3.27-8.1Z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z" />
              <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.15a11 11 0 0 0 0 9.9l3.69-2.84Z" />
              <path fill="#EA4335" d="M12 4.36c1.62 0 3.07.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0A11 11 0 0 0 2.15 7.05l3.69 2.84C6.71 7.29 9.14 4.36 12 4.36Z" />
            </svg>
            {googleBusy ? "Connecting to Google..." : "Continue with Google"}
          </button>
          <p className="auth-switch">
            {registering ? "Already have an account?" : "New to Sahulat?"}{" "}
            <Link to={registering ? "/login" : "/register"}>{registering ? "Sign in" : "Create account"}</Link>
          </p>
          {!registering && (
            <p className="auth-switch">
              Administrator? <Link to="/admin/login">Admin sign in</Link>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
