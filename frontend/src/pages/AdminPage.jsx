import { useEffect, useState } from "react";
import api from "../services/api";
import Toast from "../components/Toast";

export function AdminLoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/auth/admin/login", form);
      localStorage.setItem("sahulat_token", data.token);
      localStorage.setItem("sahulat_user", JSON.stringify(data.user));
      window.location.href = "/admin";
    } catch (err) {
      setError(err.response?.data?.message || "Invalid admin credentials");
    }
  }
  return (
    <div className="auth-page admin-auth">
      <Toast message={error} onClose={() => setError("")} />
      <div className="auth-art"><div className="auth-art-copy"><span className="eyebrow light">ADMINISTRATION</span><h1>Operate with clarity.</h1></div></div>
      <div className="auth-panel"><form className="auth-form" onSubmit={submit}><span className="eyebrow">PRIVATE ACCESS</span><h2>Admin sign in</h2><label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label><label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label><button className="button full">Sign in</button></form></div>
    </div>
  );
}

export default function AdminPage() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [applications, setApplications] = useState([]);
  const [services, setServices] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [rejectingProfileId, setRejectingProfileId] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [applicationFilter, setApplicationFilter] = useState("all");
  const [reviewingId, setReviewingId] = useState("");
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get("/admin/stats"),
      api.get("/admin/users"),
      api.get("/admin/bookings"),
      api.get("/providers/applications"),
      api.get("/feedback/admin"),
    ]).then(([s, u, b, p, f]) => {
      const results = [s, u, b, p, f];
      if (!active) return;
      if (s.status === "fulfilled") setStats(s.value.data.stats);
      if (u.status === "fulfilled") setUsers(u.value.data.users || []);
      if (b.status === "fulfilled") setBookings(b.value.data.bookings || []);
      if (p.status === "fulfilled") setApplications(p.value.data.profiles || []);
      if (f.status === "fulfilled") setFeedback(f.value.data.feedback || []);
      const failedRequest = results.find((result) => result.status === "rejected");
      if (failedRequest) {
        setToast({
          type: "error",
          message:
            failedRequest.reason?.response?.data?.message ||
            "Some admin data could not be loaded",
        });
      }
    }).finally(() => {
      if (active) setFeedbackLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let fetching = false;

    async function loadServices() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get("/admin/services");
        if (active) setServices(data.services || []);
      } catch (err) {
        if (active) {
          setToast({ type: "error", message: err.response?.data?.message || "Could not load services" });
        }
      } finally {
        fetching = false;
      }
    }

    loadServices();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") loadServices();
    }, 30000);
    window.addEventListener("focus", loadServices);
    const loadWhenVisible = () => {
      if (document.visibilityState === "visible") loadServices();
    };
    document.addEventListener("visibilitychange", loadWhenVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadServices);
      document.removeEventListener("visibilitychange", loadWhenVisible);
    };
  }, []);

  async function review(profile, decision) {
    const reason = decision === "rejected" ? rejectionReason.trim() : "";
    if (decision === "rejected" && !reason) {
      setReviewError("Please provide a rejection reason");
      return;
    }
    setReviewingId(profile._id);
    setReviewError("");
    try {
      const { data } = await api.patch(`/providers/applications/${profile._id}/review`, { decision, rejectionReason: reason });
      setApplications((current) => current.map((item) => item._id === profile._id ? data.profile : item));
      setRejectingProfileId("");
      setRejectionReason("");
      setReviewError("");
      setToast({ type: "success", message: `Provider application ${decision}` });
    } catch (err) {
      const message = err.response?.data?.message || "Could not review application";
      if (decision === "rejected") {
        setReviewError(message);
      } else {
        setToast({ type: "error", message });
      }
    } finally {
      setReviewingId("");
    }
  }

  async function reviewService(service, approvalStatus) {
    try {
      const { data } = await api.patch(`/services/${service._id}`, { approvalStatus });
      setServices((current) => current.map((item) => item._id === service._id ? data.service : item));
      setToast({ type: "success", message: `${service.name} ${approvalStatus}` });
    } catch (err) {
      setToast({ type: "error", message: err.response?.data?.message || "Could not update service" });
    }
  }

  const filteredApplications = applications.filter((profile) =>
    applicationFilter === "all" ||
    profile.verificationStatus === applicationFilter
  );

  return (
    <div className="dashboard page">
      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
      <div className="page-heading"><div><span className="eyebrow">ADMIN CONSOLE</span><h1>Operations</h1></div></div>
      <div className="stat-grid">
        {Object.entries(stats || {}).slice(0, 4).map(([key, value]) => <div className="stat-card" key={key}><span>{key.replace(/([A-Z])/g, " $1")}</span><strong>{value}</strong></div>)}
      </div>
      <h2 className="table-title">Provider applications</h2>
      <div className="application-filters" role="group" aria-label="Filter provider applications">
        {["all", "pending", "approved", "rejected"].map((filter) => (
          <button
            className={applicationFilter === filter ? "application-filter active" : "application-filter"}
            type="button"
            key={filter}
            aria-pressed={applicationFilter === filter}
            onClick={() => setApplicationFilter(filter)}
          >
            {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)}
            <span>{filter === "all"
              ? applications.length
              : applications.filter((profile) => profile.verificationStatus === filter).length}</span>
          </button>
        ))}
      </div>
      {filteredApplications.length ? (
        <div className="admin-table">
          {filteredApplications.map((profile) => {
            const history = profile.reviewHistory || [];
            const categories = Array.isArray(profile.categories)
              ? profile.categories
                  .filter((category) => typeof category === "string" && category.trim())
                  .map((category) => category.trim())
              : [];
            const serviceAreas = Array.isArray(profile.serviceAreas)
              ? profile.serviceAreas
                  .filter((area) => typeof area === "string" && area.trim())
                  .map((area) => area.trim())
              : [];
            return (
              <div className="table-row application-row" key={profile._id}>
                <div>
                  <b>{profile.user?.name}</b>
                  <small>{profile.user?.email}</small>
                  <small>
                    Provider account: {profile.user?.isActive === true
                      ? "Active"
                      : profile.user?.isActive === false
                        ? "Inactive"
                        : "Status unavailable"}
                  </small>
                  <small>Service categories: {categories.length ? categories.join(", ") : "Not provided"}</small>
                  <small>
                    Operating areas: {serviceAreas.length ? serviceAreas.join(", ") : "Not provided"}
                  </small>
                  <small>
                    Booking availability: {profile.isAvailable === true
                      ? "Available"
                      : profile.isAvailable === false
                        ? "Unavailable"
                        : "Status unavailable"}
                  </small>
                </div>
                <span className={`status status-${profile.verificationStatus}`}>
                  {profile.verificationStatus}
                </span>
                {profile.verificationStatus === "pending" && (
                  <div className="row-actions">
                    <button
                      className="button button-small"
                      disabled={reviewingId === profile._id}
                      onClick={() => review(profile, "approved")}
                    >
                      Approve
                    </button>
                    <button
                      className="button-ghost"
                      disabled={reviewingId === profile._id}
                      onClick={() => {
                        setRejectingProfileId(profile._id);
                        setRejectionReason("");
                        setReviewError("");
                      }}
                    >
                      Reject
                    </button>
                  </div>
                )}
                {profile.verificationStatus === "rejected" && (
                  <div className="row-actions">
                    <button
                      className="button button-small"
                      disabled={reviewingId === profile._id}
                      onClick={() => review(profile, "approved")}
                    >
                      Re-approve
                    </button>
                  </div>
                )}
                <details className="application-history">
                  <summary>Decision history ({history.length})</summary>
                  {history.length ? (
                    <ol>
                      {history.map((entry, index) => (
                        <li key={entry._id || `${entry.decision}-${index}`}>
                          <strong className={`status status-${entry.decision}`}>
                            {entry.decision}
                          </strong>
                          <span>
                            {entry.reviewedBy?.name || (entry.reviewedAt ? "Admin" : "Historical decision")}
                            {entry.reviewedAt && " · "}
                            {entry.reviewedAt
                              ? new Date(entry.reviewedAt).toLocaleString()
                              : "Date unavailable"}
                          </span>
                          {entry.rejectionReason && (
                            <p>{entry.rejectionReason}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : profile.rejectionReason ? (
                    <p className="application-history-legacy">
                      Previous rejection: {profile.rejectionReason}
                    </p>
                  ) : (
                    <p className="application-history-legacy">
                      No approval or rejection decisions recorded yet.
                    </p>
                  )}
                </details>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-card">
          {applications.length
            ? `No ${applicationFilter} applications.`
            : "No provider applications."}
        </div>
      )}
      <h2 className="table-title">Users</h2>
      {users.length ? <div className="admin-table">{users.slice(0, 12).map((u) => <div className="table-row" key={u._id}><div><b>{u.name}</b><small>{u.email}</small></div><span>{u.role}</span><span>{u.isActive ? "Active" : "Inactive"}</span></div>)}</div> : <div className="empty-card">No users returned.</div>}
      <h2 className="table-title">Bookings</h2>
      {bookings.length ? <div className="admin-table">{bookings.slice(0, 12).map((b) => <div className="table-row" key={b._id}><div><b>{b.trackingNumber}</b><small>{b.service?.name}</small></div><span>{b.status}</span><span>{b.paymentStatus}</span></div>)}</div> : <div className="empty-card">No bookings returned.</div>}
      <h2 className="table-title">Services</h2>
      {services.length ? <div className="admin-table">{services.slice(0, 12).map((s) => {
        const approvalStatus = s.approvalStatus === "rejected"
          ? "rejected"
          : s.approvalStatus === "approved" || s.isApproved === true
            ? "approved"
            : s.approvalStatus || (s.isApproved === false ? "pending" : "approved");
        return <div className="table-row" key={s._id}><div><b>{s.name}</b><small>{s.category} · PKR {Number(s.price).toLocaleString()}</small></div><span className={`status status-${approvalStatus}`}>{approvalStatus}</span>{approvalStatus === "pending" && <div className="row-actions"><button className="button button-small" onClick={() => reviewService(s, "approved")}>Approve</button><button className="button-ghost" onClick={() => reviewService(s, "rejected")}>Reject</button></div>}</div>;
      })}</div> : <div className="empty-card">No services available.</div>}
      <h2 className="table-title">Customer feedback</h2>
      {feedbackLoading ? <div className="loading-card">Loading customer feedback...</div> : feedback.length ? (
        <div className="feedback-admin-list">
          {feedback.map((item) => (
            <article className="feedback-admin-card" key={item._id}>
              <div className="feedback-admin-heading">
                <div>
                  <strong>{item.user?.name || "Account unavailable"}</strong>
                  <small>{item.user?.email} · {item.user?.role}</small>
                </div>
                <div>
                  <span className="status">{item.category}</span>
                  <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
                </div>
              </div>
              <p>{item.message}</p>
            </article>
          ))}
        </div>
      ) : <div className="empty-card">No customer feedback submitted yet.</div>}
      {rejectingProfileId && (
        <div
          className="logout-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !reviewingId) {
              setRejectingProfileId("");
              setRejectionReason("");
              setReviewError("");
            }
          }}
        >
          <section
            className="logout-dialog application-review-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="application-rejection-title"
          >
            <span className="eyebrow">PROVIDER APPLICATION</span>
            <h2 id="application-rejection-title">Add a rejection reason</h2>
            <p>This reason will be saved and included in the Provider’s notification.</p>
            <label htmlFor="application-rejection-reason">Rejection reason</label>
            <textarea
              id="application-rejection-reason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Explain what needs to be corrected."
              required
              autoFocus
            />
            {reviewError && (
              <div className="alert error" role="alert">{reviewError}</div>
            )}
            <div className="logout-dialog-actions">
              <button
                className="button-ghost"
                type="button"
                disabled={Boolean(reviewingId)}
                onClick={() => {
                  setRejectingProfileId("");
                  setRejectionReason("");
                  setReviewError("");
                }}
              >
                Cancel
              </button>
              <button
                className="button"
                type="button"
                disabled={Boolean(reviewingId)}
                onClick={() => {
                  const profile = applications.find(
                    (item) => item._id === rejectingProfileId
                  );
                  if (profile) review(profile, "rejected");
                }}
              >
                {reviewingId === rejectingProfileId ? "Submitting..." : "Reject application"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
