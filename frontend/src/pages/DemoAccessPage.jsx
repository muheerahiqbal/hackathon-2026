import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

export default function DemoAccessPage() {
  const [access, setAccess] = useState({ status: "loading" });

  useEffect(() => {
    let active = true;
    let requestId = 0;
    let expiryTimer;

    async function loadAccess() {
      const currentRequestId = ++requestId;
      window.clearTimeout(expiryTimer);

      try {
        const { data } = await api.get("/demo-access", {
          headers: { "Cache-Control": "no-cache" },
        });
        if (!active || currentRequestId !== requestId) return;

        if (data.status === "expired") {
          setAccess({ status: "expired" });
          return;
        }

        const remainingMs = Number(data.remainingMs);
        const expiresAt = Date.parse(data.expiresAt);
        if (
          data.status !== "active" ||
          !data.email ||
          !data.password ||
          !Number.isFinite(expiresAt) ||
          !Number.isFinite(remainingMs) ||
          remainingMs <= 0
        ) {
          setAccess({ status: "expired" });
          return;
        }

        setAccess({
          status: "active",
          email: data.email,
          password: data.password,
          expiresAt,
        });
        expiryTimer = window.setTimeout(() => {
          if (active && currentRequestId === requestId) {
            setAccess({ status: "expired" });
          }
        }, Math.min(remainingMs, 2147483647));
      } catch {
        if (active && currentRequestId === requestId) {
          setAccess({ status: "error" });
        }
      }
    }

    function reloadWhenVisible() {
      if (document.visibilityState === "visible") loadAccess();
    }

    loadAccess();
    window.addEventListener("focus", loadAccess);
    document.addEventListener("visibilitychange", reloadWhenVisible);

    return () => {
      active = false;
      requestId += 1;
      window.clearTimeout(expiryTimer);
      window.removeEventListener("focus", loadAccess);
      document.removeEventListener("visibilitychange", reloadWhenVisible);
    };
  }, []);

  return (
    <div className="dashboard page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">HACKATHON EVALUATORS</span>
          <h1>Demo Access</h1>
        </div>
      </div>
      {access.status === "loading" && (
        <div className="loading-card" role="status">Loading Demo Access...</div>
      )}
      {access.status === "error" && (
        <div className="alert error" role="alert">
          Demo Access is unavailable. Please try again later.
        </div>
      )}
      {access.status === "expired" && (
        <div className="alert error" role="status">Demo Access has expired.</div>
      )}
      {access.status === "active" && (
        <section className="demo-access-content" aria-live="polite">
          <div className="stat-grid">
            <div className="stat-card">
              <span>Admin Email</span>
              <strong>{access.email}</strong>
            </div>
            <div className="stat-card">
              <span>Admin Password</span>
              <strong>{access.password}</strong>
            </div>
          </div>
          <p>
            Use these credentials on the existing Admin Login page to access the Sahulat Admin dashboard.
          </p>
          <p>
            Access expires {new Date(access.expiresAt).toLocaleString()}.
          </p>
          <Link className="button" to="/admin/login">Open Admin Login</Link>
        </section>
      )}
    </div>
  );
}
