import { useEffect, useState } from "react";
import api from "../services/api";

export function AdminLoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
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
      <div className="auth-art"><div className="auth-art-copy"><span className="eyebrow light">ADMINISTRATION</span><h1>Operate with clarity.</h1></div></div>
      <div className="auth-panel"><form className="auth-form" onSubmit={submit}><span className="eyebrow">PRIVATE ACCESS</span><h2>Admin sign in</h2>{error && <div className="alert error">{error}</div>}<label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label><label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label><button className="button full">Sign in</button></form></div>
    </div>
  );
}

export default function AdminPage() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [applications, setApplications] = useState([]);
  const [services, setServices] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      api.get("/admin/stats"),
      api.get("/admin/users"),
      api.get("/admin/bookings"),
      api.get("/providers/applications"),
      api.get("/services"),
    ]).then(([s, u, b, p, sv]) => {
      setStats(s.data.stats);
      setUsers(u.data.users || []);
      setBookings(b.data.bookings || []);
      setApplications(p.data.profiles || []);
      setServices(sv.data.services || []);
    }).catch((err) => setError(err.response?.data?.message || "Could not load admin data"));
  }, []);

  async function review(profile, decision) {
    let rejectionReason = "";
    if (decision === "rejected") rejectionReason = window.prompt("Rejection reason") || "";
    if (decision === "rejected" && !rejectionReason) return;
    try {
      await api.patch(`/providers/applications/${profile._id}/review`, { decision, rejectionReason });
      window.location.reload();
    } catch (err) { setError(err.response?.data?.message || "Could not review application"); }
  }

  return (
    <div className="dashboard page">
      <div className="page-heading"><div><span className="eyebrow">ADMIN CONSOLE</span><h1>Operations</h1></div></div>
      {error && <div className="alert error">{error}</div>}
      <div className="stat-grid">
        {Object.entries(stats || {}).slice(0, 4).map(([key, value]) => <div className="stat-card" key={key}><span>{key.replace(/([A-Z])/g, " $1")}</span><strong>{value}</strong></div>)}
      </div>
      <h2 className="table-title">Provider applications</h2>
      {applications.length ? <div className="admin-table">{applications.map((p) => <div className="table-row" key={p._id}><div><b>{p.user?.name}</b><small>{p.user?.email}</small></div><span className={`status status-${p.verificationStatus}`}>{p.verificationStatus}</span>{p.verificationStatus === "pending" && <div className="row-actions"><button className="button button-small" onClick={() => review(p, "approved")}>Approve</button><button className="button-ghost" onClick={() => review(p, "rejected")}>Reject</button></div>}</div>)}</div> : <div className="empty-card">No provider applications.</div>}
      <h2 className="table-title">Users</h2>
      {users.length ? <div className="admin-table">{users.slice(0, 12).map((u) => <div className="table-row" key={u._id}><div><b>{u.name}</b><small>{u.email}</small></div><span>{u.role}</span><span>{u.isActive ? "Active" : "Inactive"}</span></div>)}</div> : <div className="empty-card">No users returned.</div>}
      <h2 className="table-title">Bookings</h2>
      {bookings.length ? <div className="admin-table">{bookings.slice(0, 12).map((b) => <div className="table-row" key={b._id}><div><b>{b.trackingNumber}</b><small>{b.service?.name}</small></div><span>{b.status}</span><span>{b.paymentStatus}</span></div>)}</div> : <div className="empty-card">No bookings returned.</div>}
      <h2 className="table-title">Active services</h2>
      {services.length ? <div className="admin-table">{services.slice(0, 12).map((s) => <div className="table-row" key={s._id}><div><b>{s.name}</b><small>{s.category}</small></div><strong>PKR {Number(s.price).toLocaleString()}</strong></div>)}</div> : <div className="empty-card">No active services.</div>}
    </div>
  );
}
