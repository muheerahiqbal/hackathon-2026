import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";
import ServiceArtwork from "../components/ServiceArtwork";

export default function ServicesPage() {
  const [params] = useSearchParams();
  const search = params.get("search") || "";
  const category = params.get("category") || "";
  const queryKey = `${search}\u0000${category}`;
  const [result, setResult] = useState({
    queryKey: "",
    services: [],
    loading: true,
    error: "",
  });
  const currentResult =
    result.queryKey === queryKey
      ? result
      : { services: [], loading: true, error: "" };
  const { services, loading, error } = currentResult;

  useEffect(() => {
    let active = true;
    let fetching = false;

    async function loadServices() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get("/services", {
          headers: { "Cache-Control": "no-cache" },
          params: {
            search: search || undefined,
            category: category || undefined,
          },
        });
        if (active) {
          setResult({
            queryKey,
            services: data.services || [],
            loading: false,
            error: "",
          });
        }
      } catch (err) {
        if (active) {
          setResult({
            queryKey,
            services: [],
            loading: false,
            error:
              err.response?.data?.message ||
              "Sahulat's service catalogue is unavailable. Check that the API server is running.",
          });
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
  }, [category, queryKey, search]);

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
              <ServiceArtwork service={service} className="service-art" toneClass={`tone-${index % 4}`} />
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
