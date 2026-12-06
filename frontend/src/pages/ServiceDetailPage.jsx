import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import ServiceArtwork from "../components/ServiceArtwork";
import ReviewList from "../components/ReviewList";

const objectIdPattern = /^[a-f\d]{24}$/i;

export default function ServiceDetailPage() {
  const { id } = useParams();
  const [serviceResult, setServiceResult] = useState({
    id: "",
    service: null,
    loading: true,
    error: "",
  });
  const [providerResult, setProviderResult] = useState({
    serviceId: "",
    serviceAddress: "",
    providers: [],
    error: "",
  });
  const [providerReviewResult, setProviderReviewResult] = useState({
    providerId: "",
    data: null,
    loading: false,
    error: "",
  });
  const [form, setForm] = useState({ providerId: "", serviceAddress: "", scheduledAt: "", description: "" });
  const [bookingError, setBookingError] = useState("");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  const currentServiceResult =
    serviceResult.id === id
      ? serviceResult
      : { service: null, loading: true, error: "" };
  const service = currentServiceResult.service;
  const loading = currentServiceResult.loading;
  const error = currentServiceResult.error;
  const serviceAddress = form.serviceAddress.trim();
  const providerResultMatchesRequest =
    providerResult.serviceId === service?._id &&
    providerResult.serviceAddress === serviceAddress;
  const providers = providerResultMatchesRequest ? providerResult.providers : [];
  const providersError = providerResultMatchesRequest ? providerResult.error : "";
  const providersLoading =
    user?.role === "customer" &&
    Boolean(service?._id) &&
    Boolean(serviceAddress) &&
    !providerResultMatchesRequest;
  const currentProviderReviews =
    providerReviewResult.providerId === form.providerId
      ? providerReviewResult
      : { data: null, loading: Boolean(form.providerId), error: "" };

  useEffect(() => {
    let active = true;
    let fetching = false;

    async function loadService() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get(`/services/${id}`, {
          headers: { "Cache-Control": "no-cache" },
        });
        if (active) {
          setServiceResult({
            id,
            service: data.service,
            loading: false,
            error: "",
          });
        }
      } catch (requestError) {
        if (active) {
          setServiceResult({
            id,
            service: null,
            loading: false,
            error: requestError.response?.data?.message || "Service not found",
          });
        }
      } finally {
        fetching = false;
      }
    }

    loadService();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") loadService();
    }, 30000);
    const loadWhenVisible = () => {
      if (document.visibilityState === "visible") loadService();
    };
    window.addEventListener("focus", loadService);
    document.addEventListener("visibilitychange", loadWhenVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadService);
      document.removeEventListener("visibilitychange", loadWhenVisible);
    };
  }, [id]);

  useEffect(() => {
    if (!service?._id || user?.role !== "customer" || !serviceAddress) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      api.get("/providers/available", {
        params: { serviceId: service._id, serviceAddress },
      })
        .then(({ data }) => {
          if (active) {
            setProviderResult({
              serviceId: service._id,
              serviceAddress,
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
              serviceAddress,
              providers: [],
              error: err.response?.data?.message || "Could not load eligible providers",
            });
          }
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [service?._id, user?.role, serviceAddress]);

  useEffect(() => {
    if (!form.providerId || user?.role !== "customer") return undefined;
    let active = true;

    api.get(`/reviews/provider/${form.providerId}`)
      .then(({ data }) => {
        if (active) {
          setProviderReviewResult({
            providerId: form.providerId,
            data,
            loading: false,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setProviderReviewResult({
            providerId: form.providerId,
            data: null,
            loading: false,
            error:
              requestError.response?.data?.message ||
              "Could not load provider reviews",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [form.providerId, user?.role]);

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
        <ServiceArtwork service={service} className="detail-art" />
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
            <label>Service address (include neighbourhood and city)
              <textarea
                value={form.serviceAddress}
                placeholder="Street, neighbourhood, city (e.g. DHA Phase 5, Lahore)"
                onChange={(e) => setForm({
                  ...form,
                  serviceAddress: e.target.value,
                  providerId: "",
                })}
                required
              />
            </label>
            <label>Approved provider for this address
              <select
                value={form.providerId}
                onChange={(e) => setForm({ ...form, providerId: e.target.value })}
                required
                disabled={!serviceAddress || providersLoading || providers.length === 0}
              >
                <option value="">
                  {!serviceAddress
                    ? "Enter your address to find providers"
                    : providersLoading
                      ? "Finding providers for this area..."
                      : providers.length
                        ? "Choose an approved provider"
                        : "No approved providers serve this address"}
                </option>
                {providers.map((provider) => (
                  <option value={provider._id} key={provider._id}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>
            {form.providerId && (
              <div className="selected-provider-reviews">
                <Link
                  className="text-link"
                  to={`/providers/${form.providerId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View provider profile
                </Link>
                <ReviewList
                  title="Provider reviews"
                  reviews={currentProviderReviews.data?.reviews || []}
                  averageRating={currentProviderReviews.data?.averageRating || 0}
                  totalReviews={currentProviderReviews.data?.totalReviews || 0}
                  loading={currentProviderReviews.loading}
                  error={currentProviderReviews.error}
                />
              </div>
            )}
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
