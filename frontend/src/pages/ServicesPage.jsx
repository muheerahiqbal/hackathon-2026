import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";

export default function ServicesPage() {
  const [params] = useSearchParams();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let fetching = false;

    async function loadServices() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get("/services", {
          params: {
            search: params.get("search") || undefined,
            category: params.get("category") || undefined,
          },
        });
        if (active) {
          setServices(data.services || []);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Could not load services");
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }

    setLoading(true);
    setError("");
    loadServices();
    const intervalId = window.setInterval(loadServices, 5000);
    window.addEventListener("focus", loadServices);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadServices);
    };
  }, [params]);

  return (
    <div className="page">
      <div className="page-heading">
        <div><span className="eyebrow">SERVICE DIRECTORY</span><h1>Find what you need</h1></div>
      </div>
      {loading && <div className="loading-card">Loading services...</div>}
      {error && <div className="alert error">{error}</div>}
      {!loading && !error && (
        <div className="service-grid">
          {services.map((service, index) => (
            <Link className="service-card" to={`/services/${service._id}`} key={service._id}>
              <div className={`service-art tone-${index % 4}`}><span>{service.category?.slice(0, 2).toUpperCase()}</span></div>
              <div className="service-card-copy">
                <span>{service.category}</span><h3>{service.name}</h3>
                <p>PKR {Number(service.price).toLocaleString()} <small>/ {service.priceType}</small></p>
              </div>
            </Link>
          ))}
        </div>
      )}
      {!loading && !error && !services.length && <div className="empty-card">No active services matched this search.</div>}
    </div>
  );
}
