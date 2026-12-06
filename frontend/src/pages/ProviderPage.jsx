import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import ReviewList from "../components/ReviewList";
import { useAuth } from "../context/useAuth";

export default function ProviderPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [reviewResult, setReviewResult] = useState({
    providerId: "",
    data: null,
    loading: false,
    error: "",
  });
  const [bookings, setBookings] = useState([]);
  const [serviceForm, setServiceForm] = useState({ name: "", description: "", category: "", price: "", priceType: "fixed" });
  const [serviceImage, setServiceImage] = useState(null);
  const serviceImageInput = useRef(null);
  const [serviceMessage, setServiceMessage] = useState("");
  const [serviceError, setServiceError] = useState("");
  const [serviceBusy, setServiceBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/providers/me").then(({ data }) => setProfile(data.profile)).catch((err) => setProfileError(err.response?.data?.message || "Application not found"));
    api.get("/bookings").then(({ data }) => setBookings(data.bookings || [])).catch((err) => setError(err.response?.data?.message || "Could not load jobs"));
  }, []);

  useEffect(() => {
    if (profile?.verificationStatus !== "approved" || !user?._id) {
      return undefined;
    }

    let active = true;
    api.get(`/reviews/provider/${user._id}`)
      .then(({ data }) => {
        if (active) {
          setReviewResult({
            providerId: user._id,
            data,
            loading: false,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setReviewResult({
            providerId: user._id,
            data: null,
            loading: false,
            error:
              requestError.response?.data?.message ||
              "Could not load your reviews",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [profile?.verificationStatus, user?._id]);

  async function updateStatus(booking, status) {
    try {
      await api.patch(`/bookings/${booking._id}/status`, { status });
      window.location.reload();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update status");
    }
  }

  async function submitService(event) {
    event.preventDefault();
    setServiceBusy(true);
    setServiceMessage("");
    setServiceError("");
    try {
      const formData = new FormData();
      formData.append("name", serviceForm.name);
      formData.append("description", serviceForm.description);
      formData.append("category", serviceForm.category);
      formData.append("price", serviceForm.price);
      formData.append("priceType", serviceForm.priceType);
      if (serviceImage) formData.append("image", serviceImage);

      await api.post("/services", formData);
      setServiceMessage("Service submitted for admin approval.");
      setServiceForm({ name: "", description: "", category: "", price: "", priceType: "fixed" });
      setServiceImage(null);
      if (serviceImageInput.current) serviceImageInput.current.value = "";
    } catch (err) {
      setServiceError(err.response?.data?.message || "Could not submit service");
    } finally {
      setServiceBusy(false);
    }
  }

  const nextStatus = {
    Requested: "Accepted",
    Accepted: "On the way",
    "On the way": "In Progress",
    "In Progress": "Completed",
  };

  return (
    <div className="dashboard page">
      <div className="page-heading"><div><span className="eyebrow">PROVIDER WORKSPACE</span><h1>My jobs</h1></div></div>
      {profileError && <div className="notice-card"><b>Provider application</b><p>{profileError}</p><ProviderApplyLink /></div>}
      {profile && (
        <div className="profile-status">
          <div><span>APPLICATION STATUS</span><strong className={`status status-${profile.verificationStatus}`}>{profile.verificationStatus}</strong></div>
          {profile.rejectionReason && <p>Reason: {profile.rejectionReason}</p>}
          {profile.verificationStatus === "approved" && (
            <Link className="text-link" to={`/providers/${user?._id}`}>
              View public profile
            </Link>
          )}
        </div>
      )}
      {profile?.verificationStatus === "approved" && (
        <ReviewList
          title="Reviews for my profile"
          reviews={reviewResult.data?.reviews || []}
          averageRating={reviewResult.data?.averageRating || 0}
          totalReviews={reviewResult.data?.totalReviews || 0}
          loading={reviewResult.providerId !== user?._id || reviewResult.loading}
          error={reviewResult.providerId === user?._id ? reviewResult.error : ""}
        />
      )}
      <h2 className="table-title">Submit a service</h2>
      {serviceMessage && <div className="alert success">{serviceMessage}</div>}
      {serviceError && <div className="alert error">{serviceError}</div>}
      <form className="wide-form" onSubmit={submitService}>
        <label>Service name<input value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} required /></label>
        <label>Description<textarea value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} required /></label>
        <label>Category<input value={serviceForm.category} onChange={(event) => setServiceForm({ ...serviceForm, category: event.target.value })} required /></label>
        <label>Service image<input ref={serviceImageInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setServiceImage(event.target.files?.[0] || null)} /></label>
        <label>Price (PKR)<input type="number" min="0" step="1" value={serviceForm.price} onChange={(event) => setServiceForm({ ...serviceForm, price: event.target.value })} required /></label>
        <label>Price type<select value={serviceForm.priceType} onChange={(event) => setServiceForm({ ...serviceForm, priceType: event.target.value })}><option value="fixed">Fixed</option><option value="hourly">Hourly</option></select></label>
        <button className="button" disabled={serviceBusy}>{serviceBusy ? "Submitting..." : "Submit for approval"}</button>
      </form>
      {error && <div className="alert error">{error}</div>}
      {bookings.length ? <div className="booking-list">{bookings.map((b) => (
        <article className="booking-row" key={b._id}>
          <div className="booking-icon">{b.service?.name?.slice(0, 2).toUpperCase()}</div>
          <div className="booking-main"><span>{b.trackingNumber}</span><h3>{b.service?.name}</h3><p>{b.customer?.name} · {b.serviceAddress}</p></div>
          <div className="booking-meta"><strong>PKR {Number(b.amount).toLocaleString()}</strong><span className={`status status-${b.status.toLowerCase().replaceAll(" ", "-")}`}>{b.status}</span></div>
          {nextStatus[b.status] && <button className="button button-small" onClick={() => updateStatus(b, nextStatus[b.status])}>{nextStatus[b.status]}</button>}
        </article>
      ))}</div> : <div className="empty-card">No incoming jobs.</div>}
    </div>
  );
}

function ProviderApplyLink() {
  return <a className="text-link" href="/provider/apply">Submit or update application</a>;
}

export function ProviderApplyPage() {
  const [form, setForm] = useState({ phone: "", bio: "", categories: "", serviceAreas: "" });
  const [files, setFiles] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const data = new FormData();
    data.append("phone", form.phone);
    data.append("bio", form.bio);
    data.append("categories", JSON.stringify(form.categories.split(",").map((v) => v.trim()).filter(Boolean)));
    data.append("serviceAreas", JSON.stringify(form.serviceAreas.split(",").map((v) => v.trim()).filter(Boolean)));
    [...files].forEach((file) => data.append("documents", file));
    try {
      await api.post("/providers/apply", data);
      setMessage("Provider application submitted.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit application");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page form-page">
      <div className="page-heading"><div><span className="eyebrow">PROVIDER APPLICATION</span><h1>Become a provider</h1></div></div>
      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}
      <form className="wide-form" onSubmit={submit}>
        <label>Phone number<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></label>
        <label>Bio<textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>
        <label>Categories (comma separated)<input value={form.categories} onChange={(e) => setForm({ ...form, categories: e.target.value })} placeholder="Plumbing, Electrical" required /></label>
        <label>Service areas (comma separated)<input value={form.serviceAreas} onChange={(e) => setForm({ ...form, serviceAreas: e.target.value })} placeholder="Lahore, DHA" required /></label>
        <label>Verification documents<input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setFiles(e.target.files)} required /></label>
        <p className="form-note">JPG, PNG, WEBP or PDF. Maximum 5 files, 5 MB each.</p>
        <button className="button" disabled={busy}>{busy ? "Uploading..." : "Submit application"}</button>
      </form>
    </div>
  );
}
