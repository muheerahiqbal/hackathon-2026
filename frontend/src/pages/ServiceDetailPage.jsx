import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function ServiceDetailPage() {
  const { id } = useParams();
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ providerId: "", serviceAddress: "", scheduledAt: "", description: "" });
  const [bookingError, setBookingError] = useState("");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api.get(`/services/${id}`)
      .then(({ data }) => setService(data.service))
      .catch((err) => setError(err.response?.data?.message || "Service not found"))
      .finally(() => setLoading(false));
  }, [id]);

  async function createBooking(e) {
    e.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: `/services/${id}` } });
      return;
    }
    setBusy(true);
    setBookingError("");
    try {
      await api.post("/bookings", { serviceId: id, ...form });
      navigate("/account/bookings");
    } catch (err) {
      setBookingError(err.response?.data?.message || "Could not create booking");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-loader">Loading service...</div>;
  if (error) return <div className="page"><div className="alert error">{error}</div></div>;

  return (
    <div className="detail-page page">
      <div className="detail-main">
        <div className="detail-art"><span>{service.category?.slice(0, 2).toUpperCase()}</span></div>
        <span className="eyebrow">{service.category}</span>
        <h1>{service.name}</h1>
        <p className="detail-description">{service.description}</p>
        <div className="price-block">
          <small>STARTING FROM</small>
          <strong>PKR {Number(service.price).toLocaleString()}</strong>
          <span> / {service.priceType}</span>
        </div>
      </div>
      <aside className="booking-card">
        <span className="eyebrow">REQUEST A BOOKING</span>
        <h2>Choose your details</h2>
        {bookingError && <div className="alert error">{bookingError}</div>}
        {user?.role !== "customer" && user && <div className="alert">Only customer accounts can create bookings.</div>}
        <form onSubmit={createBooking}>
          <label>Approved provider user ID
            <input value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })} placeholder="Provider MongoDB user ID" required />
          </label>
          <label>Service address
            <textarea value={form.serviceAddress} onChange={(e) => setForm({ ...form, serviceAddress: e.target.value })} required />
          </label>
          <label>Preferred date and time
            <input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} required />
          </label>
          <label>Job details
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <button className="button full" disabled={busy || (user && user.role !== "customer")}>{busy ? "Submitting..." : "Request booking"}</button>
          {!user && <p className="form-note">You will be asked to sign in before booking.</p>}
        </form>
      </aside>
    </div>
  );
}
