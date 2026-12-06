import { useState } from "react";
import api from "../services/api";

export default function FeedbackPage() {
  const [category, setCategory] = useState("experience");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (message.trim().length < 5) {
      setError("Please share at least five characters of feedback.");
      return;
    }

    setBusy(true);
    try {
      await api.post("/feedback", { category, message: message.trim() });
      setMessage("");
      setSuccess("Thank you. Your feedback has been sent to the Sahulat team.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Could not send feedback. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page feedback-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR VOICE MATTERS</span>
          <h1>Help us make Sahulat better</h1>
        </div>
      </div>
      <p className="feedback-intro">
        Tell us what worked, what got in the way, or what you would like to see next.
        Your note goes directly to the Sahulat team.
      </p>
      {success && <div className="alert success" role="status">{success}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <form className="wide-form feedback-form" onSubmit={submit}>
        <label>
          What is this about?
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="experience">My experience</option>
            <option value="suggestion">A suggestion</option>
            <option value="bug">A problem or bug</option>
            <option value="other">Something else</option>
          </select>
        </label>
        <label>
          Your feedback
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Share the details that will help us understand."
            maxLength={2000}
            minLength={5}
            required
          />
        </label>
        <div className="feedback-form-footer">
          <small>{message.length}/2000 characters</small>
          <button className="button" disabled={busy}>
            {busy ? "Sending..." : "Send feedback"}
          </button>
        </div>
      </form>
    </div>
  );
}
