import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3, ShieldCheck, Sparkles } from "lucide-react";
import api from "../services/api";
import ServiceArtwork from "../components/ServiceArtwork";

export default function HomePage() {
  const [services, setServices] = useState([]);
  const [serviceError, setServiceError] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    let fetching = false;

    async function loadServices() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get("/services", {
          headers: { "Cache-Control": "no-cache" },
        });
        if (active) {
          setServices(data.services || []);
          setServiceError("");
        }
      } catch (requestError) {
        if (active) {
          setServiceError(
            requestError.response?.data?.message ||
              "Sahulat's service catalogue is unavailable. Check that the API server is running."
          );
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

  function search(e) {
    e.preventDefault();
    navigate(`/services${query ? `?search=${encodeURIComponent(query)}` : ""}`);
  }

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow">YOUR TO-DO LIST HAS A LOCAL BACKUP</span>
          <h1>Home tasks, meet<br /><em>your local pro.</em></h1>
          <p>Browse services, book a verified provider, and follow each job from request to completion.</p>
          <form className="search-bar" onSubmit={search}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What service do you need?" />
            <button className="button" type="submit">Find a service <ArrowRight size={18} /></button>
          </form>
          <div className="trust-row">
            <span><ShieldCheck size={16} /> Verified providers</span>
            <span><Clock3 size={16} /> Simple booking</span>
            <span><Sparkles size={16} /> Clear pricing</span>
          </div>
        </div>
        <div className="hero-visual" aria-label="Sahulat services">
          <div className="hero-orbit orbit-one"></div>
          <div className="hero-orbit orbit-two"></div>
          <div className="hero-card main-card"><span>✦</span><b>Trusted help</b><small>Nearby professionals</small></div>
          <div className="hero-card small-card"><b>One place</b><small>From request to done</small></div>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <div><span className="eyebrow">EXPLORE SAHULAT</span><h2>Services for real life</h2></div>
          <Link className="text-link" to="/services">View all <ArrowRight size={16} /></Link>
        </div>
        {serviceError && <div className="alert error" role="alert">{serviceError}</div>}
        {services.length ? (
          <div className="service-grid">
            {services.slice(0, 6).map((service, index) => (
              <Link className="service-card" to={`/services/${service._id}`} key={service._id}>
                <ServiceArtwork service={service} className="service-art" toneClass={`tone-${index % 4}`} />
                <div className="service-card-copy">
                  <span>{service.category}</span>
                  <h3>{service.name}</h3>
                  <p>From PKR {Number(service.price).toLocaleString()} <small>/ {service.priceType}</small></p>
                </div>
              </Link>
            ))}
          </div>
        ) : serviceError ? null : (
          <div className="empty-card">Service listings will appear when the backend catalogue is available.</div>
        )}
      </section>

      <section className="story-strip">
        <div><span>01</span><h3>Choose</h3><p>Find the exact service and schedule that fits.</p></div>
        <div><span>02</span><h3>Connect</h3><p>Meet an approved provider and follow the job.</p></div>
        <div><span>03</span><h3>Complete</h3><p>Review the experience once the work is done.</p></div>
      </section>
    </>
  );
}
