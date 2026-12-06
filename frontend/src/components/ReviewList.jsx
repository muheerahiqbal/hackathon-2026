import { Star } from "lucide-react";

export default function ReviewList({
  reviews = [],
  averageRating = 0,
  totalReviews = 0,
  loading = false,
  error = "",
  title = "Customer reviews",
}) {
  return (
    <section className="reviews-panel">
      <div className="reviews-heading">
        <div>
          <span className="eyebrow">REAL CUSTOMER FEEDBACK</span>
          <h2>{title}</h2>
        </div>
        {totalReviews > 0 && (
          <div className="rating-summary" aria-label={`${averageRating} out of 5 from ${totalReviews} reviews`}>
            <strong><Star size={17} fill="currentColor" /> {Number(averageRating).toFixed(1)}</strong>
            <span>{totalReviews} {totalReviews === 1 ? "review" : "reviews"}</span>
          </div>
        )}
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {loading ? (
        <div className="loading-card">Loading customer reviews...</div>
      ) : reviews.length ? (
        <div className="reviews-list">
          {reviews.map((review) => (
            <article className="review-card" key={review._id}>
              <div className="review-card-heading">
                <strong>{review.customer?.name || "Customer"}</strong>
                <time dateTime={review.createdAt}>
                  {new Date(review.createdAt).toLocaleDateString()}
                </time>
              </div>
              <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                {Array.from({ length: 5 }, (_, index) => (
                  <Star
                    key={index}
                    size={15}
                    fill={index < review.rating ? "currentColor" : "none"}
                  />
                ))}
              </div>
              <p>{review.comment}</p>
            </article>
          ))}
        </div>
      ) : error ? null : (
        <div className="empty-card">No customer reviews yet.</div>
      )}
    </section>
  );
}
