import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3, ShieldCheck, Sparkles } from "lucide-react";
import api from "../services/api";

export default function HomePage() {
  const [services, setServices] = useState([]);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/services").then(({ data }) => setServices(data.services || [])).catch(() => setServices([]));
  }, []);

  function search(e) {
    e.preventDefault();
    navigate(`/services${query ? `?search=${encodeURIComponent(query)}` : ""}`);
  }

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow">EVERYDAY HELP, DONE WELL</span>
          <h1>Care for your home.<br /><em>Confidence for every day.</em></h1>
          <p>Find verified local professionals for home, health and essential services across Pakistan.</p>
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
          <div className="hero-card small-card"><b>4.9</b><small>Average rating</small></div>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <div><span className="eyebrow">EXPLORE SAHULAT</span><h2>Services for real life</h2></div>
          <Link className="text-link" to="/services">View all <ArrowRight size={16} /></Link>
        </div>
        {services.length ? (
          <div className="service-grid">
            {services.slice(0, 6).map((service, index) => (
              <Link className="service-card" to={`/services/${service._id}`} key={service._id}>
                <div className={`service-art tone-${index % 4}`}>
                  <span>{service.category?.slice(0, 2).toUpperCase()}</span>
                </div>
                <div className="service-card-copy">
                  <span>{service.category}</span>
                  <h3>{service.name}</h3>
                  <p>From PKR {Number(service.price).toLocaleString()} <small>/ {service.priceType}</small></p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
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
