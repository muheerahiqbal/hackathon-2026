import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import ServiceArtwork from "../components/ServiceArtwork";
import ReviewList from "../components/ReviewList";

const objectIdPattern = /^[a-f\d]{24}$/i;

const collectServiceAreas = function (providers) {
  const areas = new Map();

  providers.forEach((provider) => {
    if (!Array.isArray(provider.serviceAreas)) return;
    provider.serviceAreas.forEach((area) => {
      if (typeof area !== "string" || !area.trim()) return;
      const trimmedArea = area.trim();
      const normalizedArea = trimmedArea.toLowerCase();
      if (!areas.has(normalizedArea)) areas.set(normalizedArea, trimmedArea);
    });
  });

  return [...areas.values()];
};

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
    serviceArea: "",
    providers: [],
    error: "",
  });
  const [serviceAreaResult, setServiceAreaResult] = useState({
    serviceId: "",
    areas: [],
    error: "",
  });
  const [serviceAreaSelection, setServiceAreaSelection] = useState({
    serviceId: "",
    area: "",
  });
  const [providerSelection, setProviderSelection] = useState({
    serviceId: "",
    serviceArea: "",
    providerId: "",
  });
  const [providerReviewResult, setProviderReviewResult] = useState({
    providerId: "",
    data: null,
    loading: false,
    error: "",
  });
  const [form, setForm] = useState({ serviceAddress: "", scheduledAt: "", description: "" });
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
  const selectedServiceArea =
    serviceAreaSelection.serviceId === service?._id
      ? serviceAreaSelection.area
      : "";
  const selectedProviderId =
    providerSelection.serviceId === service?._id &&
    providerSelection.serviceArea === selectedServiceArea
      ? providerSelection.providerId
      : "";
  const serviceAreaResultMatchesRequest =
    serviceAreaResult.serviceId === service?._id;
  const serviceAreas = serviceAreaResultMatchesRequest
    ? serviceAreaResult.areas
    : [];
  const serviceAreasError = serviceAreaResultMatchesRequest
    ? serviceAreaResult.error
    : "";
  const serviceAreasLoading =
    user?.role === "customer" &&
    Boolean(service?._id) &&
    !serviceAreaResultMatchesRequest;
  const providerResultMatchesRequest =
    providerResult.serviceId === service?._id &&
    providerResult.serviceArea === selectedServiceArea;
  const providers = providerResultMatchesRequest ? providerResult.providers : [];
  const providersError = providerResultMatchesRequest ? providerResult.error : "";
  const providersLoading =
    user?.role === "customer" &&
    Boolean(service?._id) &&
    Boolean(selectedServiceArea) &&
    !providerResultMatchesRequest;
  const currentProviderReviews =
    providerReviewResult.providerId === selectedProviderId
      ? providerReviewResult
      : { data: null, loading: Boolean(selectedProviderId), error: "" };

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
    if (!service?._id || user?.role !== "customer") {
      return;
    }

    let active = true;
    api.get("/providers/available", {
      params: { serviceId: service._id },
    })
      .then(({ data }) => {
        if (active) {
          const eligibleProviders = Array.isArray(data.providers)
            ? data.providers
            : [];
          setServiceAreaResult({
            serviceId: service._id,
            areas: collectServiceAreas(eligibleProviders),
            error: "",
          });
        }
      })
      .catch((err) => {
        if (active) {
          setServiceAreaResult({
            serviceId: service._id,
            areas: [],
            error:
              err.response?.data?.message ||
              "Could not load supported provider areas",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [service?._id, user?.role]);

  useEffect(() => {
    if (!service?._id || user?.role !== "customer" || !selectedServiceArea) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      api.get("/providers/available", {
        params: { serviceId: service._id, serviceArea: selectedServiceArea },
      })
        .then(({ data }) => {
          if (active) {
            setProviderResult({
              serviceId: service._id,
              serviceArea: selectedServiceArea,
              providers: Array.isArray(data.providers) ? data.providers : [],
              error: "",
            });
          }
        })
        .catch((err) => {
          if (active) {
            setProviderResult({
              serviceId: service._id,
              serviceArea: selectedServiceArea,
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
  }, [service?._id, user?.role, selectedServiceArea]);

  useEffect(() => {
    if (!selectedProviderId || user?.role !== "customer") return undefined;
    let active = true;

    api.get(`/reviews/provider/${selectedProviderId}`)
      .then(({ data }) => {
        if (active) {
          setProviderReviewResult({
            providerId: selectedProviderId,
            data,
            loading: false,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setProviderReviewResult({
            providerId: selectedProviderId,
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
  }, [selectedProviderId, user?.role]);

  async function createBooking(e) {
    e.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: `/services/${id}` } });
      return;
    }

    const serviceId = service?._id;
    const providerId = selectedProviderId.trim();
    const serviceArea = selectedServiceArea.trim();
    const scheduledDate = new Date(form.scheduledAt);

    if (!objectIdPattern.test(serviceId || "")) {
      setBookingError("This service has an invalid ID. Please choose it again from the service list.");
      return;
    }

    if (!objectIdPattern.test(providerId)) {
      setBookingError("Enter the provider account's 24-character MongoDB User ID.");
      return;
    }

    if (!serviceArea) {
      setBookingError("Select a supported provider operating area.");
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
        serviceArea,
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
        {serviceAreasError && <div className="alert error">{serviceAreasError}</div>}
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
            <label>Supported provider operating area
              <select
                value={selectedServiceArea}
                onChange={(e) => {
                  setServiceAreaSelection({
                    serviceId: service._id,
                    area: e.target.value,
                  });
                }}
                required
                disabled={serviceAreasLoading || serviceAreas.length === 0}
              >
                <option value="">
                  {serviceAreasLoading
                    ? "Loading supported areas..."
                    : serviceAreas.length
                      ? "Choose a supported area"
                      : "No approved, available providers match this service with saved operating areas"}
                </option>
                {serviceAreas.map((area) => (
                  <option value={area} key={area}>
                    {area}
                  </option>
                ))}
              </select>
            </label>
            <label>Service address (include neighbourhood and city)
              <textarea
                value={form.serviceAddress}
                placeholder="Street, neighbourhood, city (e.g. DHA Phase 5, Lahore)"
                onChange={(e) => setForm({
                  ...form,
                  serviceAddress: e.target.value,
                })}
                required
              />
            </label>
            <label>Approved provider for this area
              <select
                value={selectedProviderId}
                onChange={(e) => setProviderSelection({
                  serviceId: service._id,
                  serviceArea: selectedServiceArea,
                  providerId: e.target.value,
                })}
                required
                disabled={!serviceAddress || !selectedServiceArea || providersLoading || providers.length === 0}
              >
                <option value="">
                  {!serviceAddress
                    ? "Enter your complete service address"
                    : !selectedServiceArea
                      ? "Choose a supported provider area"
                    : providersLoading
                      ? "Finding providers for this area..."
                      : providers.length
                        ? "Choose an approved provider"
                        : "No approved providers serve this area"}
                </option>
                {providers.map((provider) => (
                  <option value={provider._id} key={provider._id}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>
            {selectedProviderId && (
              <div className="selected-provider-reviews">
                <Link
                  className="text-link"
                  to={`/providers/${selectedProviderId}`}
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
            <button className="button full" disabled={busy || !serviceAddress || !selectedServiceArea || providersLoading || providers.length === 0}>
              {busy ? "Submitting..." : "Request booking"}
            </button>
          </form>
        )}
      </aside>
    </div>
  );
}
