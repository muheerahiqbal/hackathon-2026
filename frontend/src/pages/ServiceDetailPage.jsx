import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

const objectIdPattern = /^[a-f\d]{24}$/i;

export default function ServiceDetailPage() {
  const { id } = useParams();
  const [service, setService] = useState(null);
  const [providerResult, setProviderResult] = useState({
    serviceId: "",
    providers: [],
    error: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ providerId: "", serviceAddress: "", scheduledAt: "", description: "" });
  const [bookingError, setBookingError] = useState("");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  const providerResultMatchesService = providerResult.serviceId === service?._id;
  const providers = providerResultMatchesService ? providerResult.providers : [];
  const providersError = providerResultMatchesService ? providerResult.error : "";
  const providersLoading =
    user?.role === "customer" && Boolean(service?._id) && !providerResultMatchesService;

  useEffect(() => {
    api.get(`/services/${id}`)
      .then(({ data }) => setService(data.service))
      .catch((err) => setError(err.response?.data?.message || "Service not found"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!service?._id || user?.role !== "customer") {
      return;
    }

    let active = true;
    api.get("/providers/available", { params: { serviceId: service._id } })
      .then(({ data }) => {
        if (active) {
          setProviderResult({
            serviceId: service._id,
            providers: data.providers || [],
            error: "",
          });
          setForm((current) => ({ ...current, providerId: "" }));
        }
      })
      .catch((err) => {
        if (active) {
          setProviderResult({
            serviceId: service._id,
            providers: [],
            error: err.response?.data?.message || "Could not load eligible providers",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [service?._id, user?.role]);

  async function createBooking(e) {
    e.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: `/services/${id}` } });
      return;
    }

    const serviceId = service?._id;
    const providerId = form.providerId.trim();
    const scheduledDate = new Date(form.scheduledAt);

    if (!objectIdPattern.test(serviceId || "")) {
      setBookingError("This service has an invalid ID. Please choose it again from the service list.");
      return;
    }

    if (!objectIdPattern.test(providerId)) {
      setBookingError("Enter the provider account's 24-character MongoDB User ID.");
      return;
    }

    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
      setBookingError("Please select a valid future date and time.");
      return;
    }

    setBusy(true);
    setBookingError("");
    try {
      await api.post("/bookings", {
        serviceId,
        providerId,
        serviceAddress: form.serviceAddress.trim(),
        scheduledAt: scheduledDate.toISOString(),
        description: form.description.trim(),
      });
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
        {providersError && <div className="alert error">{providersError}</div>}
        {!user && (
          <p className="form-note">
            <Link to="/login" state={{ from: `/services/${id}` }}>Sign in</Link> to see available providers and request a booking.
          </p>
        )}
        {user && user.role !== "customer" && (
          <div className="alert">Only customer accounts can create bookings.</div>
        )}
        {user?.role === "customer" && (
          <form onSubmit={createBooking}>
            <label>Approved provider
              <select
                value={form.providerId}
                onChange={(e) => setForm({ ...form, providerId: e.target.value })}
                required
                disabled={providersLoading || providers.length === 0}
              >
                <option value="">
                  {providersLoading
                    ? "Loading available providers..."
                    : providers.length
                      ? "Choose an approved provider"
                      : "No eligible providers available"}
                </option>
                {providers.map((provider) => (
                  <option value={provider._id} key={provider._id}>
                    {provider.name}
                  </option>
                ))}
              </select>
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
            <button className="button full" disabled={busy || providersLoading || providers.length === 0}>
              {busy ? "Submitting..." : "Request booking"}
            </button>
          </form>
        )}
      </aside>
    </div>
  );
}
