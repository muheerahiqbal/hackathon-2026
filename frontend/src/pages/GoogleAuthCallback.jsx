import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const roleHome = {
  customer: "/account",
  provider: "/provider",
  admin: "/admin",
};

export default function GoogleAuthCallback() {
  const { completeGoogleLogin } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`
    );

    if (!token) {
      setError("Google sign-in did not return a session. Please try again.");
      return;
    }

    completeGoogleLogin(token)
      .then((user) => {
        const requestedPath = sessionStorage.getItem("sahulat_google_return_to");
        sessionStorage.removeItem("sahulat_google_return_to");
        const safeRequestedPath =
          requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
            ? requestedPath
            : "";
        navigate(safeRequestedPath || roleHome[user.role] || "/", { replace: true });
      })
      .catch((authError) => {
        setError(
          authError.response?.data?.message ||
            "Could not finish signing in with Google. Please try again."
        );
      });
  }, [completeGoogleLogin, navigate]);

  if (error) {
    return (
      <div className="page not-found">
        <div className="alert error" role="alert">{error}</div>
        <Link className="button" to="/login">Back to sign in</Link>
      </div>
    );
  }

  return <div className="page-loader" role="status">Completing Google sign-in...</div>;
}
