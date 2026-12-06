import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthPage({ mode }) {
  const registering = mode === "register";
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "customer" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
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
          {error && <div className="alert error">{error}</div>}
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
          <button className="button full" disabled={busy}>{busy ? "Please wait..." : registering ? "Create account" : "Sign in"}</button>
          <p className="auth-switch">
            {registering ? "Already have an account?" : "New to Sahulat?"}{" "}
            <Link to={registering ? "/login" : "/register"}>{registering ? "Sign in" : "Create account"}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
