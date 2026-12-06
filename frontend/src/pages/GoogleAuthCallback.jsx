import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const roleHome = {
  customer: "/account",
  provider: "/provider",
  admin: "/admin",
};

const rolePaths = {
  customer: ["/account"],
  provider: ["/provider"],
  admin: ["/admin"],
};

function getRoleRedirect(role, requestedPath) {
  if (requestedPath?.startsWith("/") && !requestedPath.startsWith("//")) {
    const requestedUrl = new URL(requestedPath, window.location.origin);
    const allowedPaths = [
      "/services",
      "/notifications",
      ...(rolePaths[role] || []),
    ];
    const allowed = allowedPaths.some((path) =>
      requestedUrl.pathname === path || requestedUrl.pathname.startsWith(`${path}/`)
    );

    if (allowed) return requestedPath;
  }

  return roleHome[role] || "/";
}

export default function GoogleAuthCallback() {
  const { completeGoogleLogin } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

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
      navigate("/login?oauthError=google_failed", { replace: true });
      return;
    }

    completeGoogleLogin(token)
      .then((user) => {
        const requestedPath = sessionStorage.getItem("sahulat_google_return_to");
        sessionStorage.removeItem("sahulat_google_return_to");
        navigate(getRoleRedirect(user.role, requestedPath), { replace: true });
      })
      .catch(() => {
        navigate("/login?oauthError=google_failed", { replace: true });
      });
  }, [completeGoogleLogin, navigate]);

  return <div className="page-loader" role="status">Completing Google sign-in...</div>;
}
