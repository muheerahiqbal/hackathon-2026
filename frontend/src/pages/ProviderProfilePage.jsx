import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";
import ReviewList from "../components/ReviewList";
import api from "../services/api";

export default function ProviderProfilePage() {
  const { providerId } = useParams();
  const [result, setResult] = useState({
    providerId: "",
    data: null,
    loading: true,
    error: "",
  });
  const current =
    result.providerId === providerId
      ? result
      : { data: null, loading: true, error: "" };

  useEffect(() => {
    let active = true;
    api.get(`/reviews/provider/${providerId}`)
      .then(({ data }) => {
        if (active) {
          setResult({ providerId, data, loading: false, error: "" });
        }
      })
      .catch((requestError) => {
        if (active) {
          setResult({
            providerId,
            data: null,
            loading: false,
            error:
              requestError.response?.data?.message ||
              "Could not load this provider profile",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [providerId]);

  if (current.loading) {
    return <div className="page-loader">Loading provider profile...</div>;
  }
  if (current.error) {
    return (
      <div className="page">
        <div className="alert error" role="alert">{current.error}</div>
        <Link className="text-link" to="/services"><ArrowLeft size={16} /> Back to services</Link>
      </div>
    );
  }

  const { provider, reviews, averageRating, totalReviews } = current.data;

  return (
    <div className="page provider-public-page">
      <Link className="text-link" to="/services"><ArrowLeft size={16} /> Explore services</Link>
      <section className="provider-profile-hero">
        <div className="provider-avatar" aria-hidden="true">
          {provider.name?.[0]?.toUpperCase() || "P"}
        </div>
        <div className="provider-profile-copy">
          <span className="eyebrow">APPROVED SAHULAT PROVIDER</span>
          <h1>{provider.name}</h1>
          {provider.bio && <p>{provider.bio}</p>}
          {provider.categories?.length > 0 && (
            <div className="profile-tags">
              {provider.categories.map((category) => (
                <span key={category}>{category}</span>
              ))}
            </div>
          )}
        </div>
        <div className="provider-profile-rating">
          {totalReviews > 0 ? (
            <>
              <strong><Star size={20} fill="currentColor" /> {Number(averageRating).toFixed(1)}</strong>
              <span>{totalReviews} verified {totalReviews === 1 ? "review" : "reviews"}</span>
            </>
          ) : (
            <span>No reviews yet</span>
          )}
          <Link className="button button-small" to="/services">
            Find a service <ArrowRight size={15} />
          </Link>
        </div>
      </section>
      <ReviewList
        reviews={reviews}
        averageRating={averageRating}
        totalReviews={totalReviews}
      />
    </div>
  );
}
