import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CircleDollarSign, Clock3, Star, X } from "lucide-react";
import api from "../services/api";
import Toast from "../components/Toast";
import { useAuth } from "../context/useAuth";
import {
  addDemoWalletCredit,
  DEMO_CREDIT_AMOUNTS,
  DEMO_WALLET_BALANCE_LIMIT,
  readDemoWallet,
} from "../utils/demoWallet";

export function CustomerDashboard() {
  const [bookings, setBookings] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api.get("/bookings"), api.get("/wallet"), api.get("/reviews/mine")])
      .then(([b, w, r]) => {
        setBookings(b.data.bookings || []);
        setWallet(w.data.wallet);
        setReviews(r.data.reviews || []);
      })
      .catch((err) => setError(err.response?.data?.message || "Could not load account"));
  }, []);
  const active = bookings.filter((b) => !["Completed", "Cancelled"].includes(b.status));
  return (
    <div className="dashboard page">
      <div className="page-heading"><div><span className="eyebrow">CUSTOMER ACCOUNT</span><h1>My dashboard</h1></div><Link className="button" to="/services">Book a service</Link></div>
      {error && <div className="alert error">{error}</div>}
      <div className="stat-grid">
        <div className="stat-card"><Clock3 /><span>Active bookings</span><strong>{active.length}</strong></div>
        <div className="stat-card"><Check /><span>Completed</span><strong>{bookings.filter((b) => b.status === "Completed").length}</strong></div>
        <div className="stat-card"><CircleDollarSign /><span>Wallet balance</span><strong>PKR {Number(wallet?.balance || 0).toLocaleString()}</strong></div>
      </div>
      <SectionTitle title="Recent bookings" link="/account/bookings" />
      <BookingList
        bookings={bookings.slice(0, 5)}
        reviewedBookingIds={getReviewedBookingIds(reviews)}
        onReviewSubmitted={(review) => setReviews((current) => [review, ...current])}
      />
    </div>
  );
}

export function BookingHistoryPage() {
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api.get("/bookings"), api.get("/reviews/mine")])
      .then(([bookingResponse, reviewResponse]) => {
        setBookings(bookingResponse.data.bookings || []);
        setReviews(reviewResponse.data.reviews || []);
      })
      .catch((err) => setError(err.response?.data?.message || "Could not load bookings"))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div className="dashboard page">
      <div className="page-heading"><div><span className="eyebrow">CUSTOMER ACCOUNT</span><h1>Booking history</h1></div></div>
      {error && <div className="alert error">{error}</div>}
      {loading ? <div className="loading-card">Loading bookings and reviews...</div> : (
        <>
          <BookingList
            bookings={bookings}
            reviewedBookingIds={getReviewedBookingIds(reviews)}
            onReviewSubmitted={(review) => {
              setReviews((current) => [review, ...current]);
              api.get("/reviews/mine")
                .then(({ data }) => setReviews(data.reviews || []))
                .catch((requestError) => {
                  setError(
                    requestError.response?.data?.message ||
                      "Review submitted, but history could not be refreshed"
                  );
                });
            }}
          />
          <SectionTitle title="My reviews" />
          {reviews.length ? (
            <div className="review-history-list">
              {reviews.map((review) => (
                <article className="review-card" key={review._id}>
                  <div className="review-card-heading">
                    <strong>{review.booking?.service?.name || "Completed service"}</strong>
                    <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString()}</time>
                  </div>
                  <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star key={index} size={15} fill={index < review.rating ? "currentColor" : "none"} />
                    ))}
                  </div>
                  <p>{review.comment}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-card">Your submitted reviews will appear here.</div>
          )}
        </>
      )}
    </div>
  );
}

const getReviewedBookingIds = function (reviews) {
  return reviews
    .map((review) =>
      typeof review.booking === "string"
        ? review.booking
        : review.booking?._id
    )
    .filter(Boolean);
};

function SectionTitle({ title, link }) {
  return <div className="section-heading compact"><h2>{title}</h2>{link && <Link className="text-link" to={link}>View all</Link>}</div>;
}

function BookingList({
  bookings,
  onRefresh,
  reviewedBookingIds = [],
  onReviewSubmitted,
}) {
  const [busy, setBusy] = useState("");
  const [reviewTarget, setReviewTarget] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  const [toast, setToast] = useState("");
  async function cancel(id) {
    setBusy(id);
    try {
      await api.patch(`/bookings/${id}/status`, { status: "Cancelled" });
      onRefresh?.();
      window.location.reload();
    } catch (err) {
      setToast(err.response?.data?.message || "Could not cancel booking");
    } finally {
      setBusy("");
    }
  }
  function openReview(booking) {
    setReviewTarget(booking);
    setRating(0);
    setComment("");
    setReviewError("");
    setReviewSuccess("");
  }
  async function submitReview(event) {
    event.preventDefault();
    if (rating < 1 || rating > 5) {
      setReviewError("Choose a rating from 1 to 5 stars.");
      return;
    }
    if (comment.trim().length < 3) {
      setReviewError("Write at least 3 characters in your review.");
      return;
    }

    setBusy(reviewTarget._id);
    setReviewError("");
    try {
      const { data } = await api.post("/reviews", {
        bookingId: reviewTarget._id,
        rating,
        comment: comment.trim(),
      });
      onReviewSubmitted?.(data.review);
      setReviewSuccess("Review submitted. Thank you for sharing your experience.");
      setReviewTarget(null);
    } catch (err) {
      setReviewError(err.response?.data?.message || "Could not submit review");
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <Toast message={toast} onClose={() => setToast("")} />
      {reviewSuccess && <div className="alert success" role="status">{reviewSuccess}</div>}
      {!bookings.length ? <div className="empty-card">No bookings yet.</div> : (
        <div className="booking-list">{bookings.map((b) => {
          const reviewed = reviewedBookingIds.includes(b._id);
          return (
            <article className="booking-row" key={b._id}>
              <div className="booking-icon">{b.service?.name?.slice(0, 2).toUpperCase()}</div>
              <div className="booking-main"><span>{b.trackingNumber}</span><h3>{b.service?.name}</h3><p>{b.provider?.name || "Provider"} · {new Date(b.scheduledAt).toLocaleString()}</p></div>
              <div className="booking-meta"><strong>PKR {Number(b.amount).toLocaleString()}</strong><span className={`status status-${b.status.toLowerCase().replaceAll(" ", "-")}`}>{b.status}</span></div>
              {b.status === "Requested" && <button className="button-ghost" disabled={busy === b._id} onClick={() => cancel(b._id)}>Cancel</button>}
              {b.status === "Completed" && (
                reviewed
                  ? <span className="status status-approved">Reviewed</span>
                  : <button className="button-ghost" disabled={busy === b._id} onClick={() => openReview(b)}>Write a review</button>
              )}
              {!["Completed", "Cancelled"].includes(b.status) && b.paymentStatus !== "Paid" && <Link className="button button-small" to="/account/wallet">Pay</Link>}
            </article>
          );
        })}</div>
      )}
      {reviewTarget && (
        <div
          className="logout-modal-backdrop review-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setReviewTarget(null);
            }
          }}
        >
          <section
            className="review-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
          >
            <div className="review-dialog-heading">
              <div>
                <span className="eyebrow">COMPLETED BOOKING</span>
                <h2 id="review-dialog-title">How was {reviewTarget.service?.name}?</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close review form"
                onClick={() => setReviewTarget(null)}
                disabled={Boolean(busy)}
              >
                <X size={18} />
              </button>
            </div>
            {reviewError && <div className="alert error" role="alert">{reviewError}</div>}
            <form onSubmit={submitReview}>
              <fieldset className="rating-input">
                <legend>Your rating</legend>
                <div>
                  {Array.from({ length: 5 }, (_, index) => {
                    const value = index + 1;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-label={`Rate ${value} ${value === 1 ? "star" : "stars"}`}
                        aria-pressed={rating === value}
                        onClick={() => setRating(value)}
                      >
                        <Star size={30} fill={value <= rating ? "currentColor" : "none"} />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <label>
                Your review
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  minLength={3}
                  maxLength={1000}
                  placeholder="What should another customer know?"
                  required
                />
              </label>
              <div className="feedback-form-footer">
                <small>{comment.length}/1000 characters</small>
                <button className="button" disabled={Boolean(busy)}>
                  {busy ? "Submitting..." : "Submit review"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function WalletPage() {
  const { user } = useAuth();
  const localDemoFunding = import.meta.env.DEV;
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [demoAmount, setDemoAmount] = useState("");
  const [demoFunding, setDemoFunding] = useState(false);
  const [demoMessage, setDemoMessage] = useState("");
  const [demoWalletState, setDemoWalletState] = useState(() => {
    if (localDemoFunding || !user?._id) {
      return { wallet: null, error: "" };
    }
    try {
      return { wallet: readDemoWallet(localStorage, user._id), error: "" };
    } catch (demoWalletError) {
      return { wallet: null, error: demoWalletError.message };
    }
  });
  const demoRequestRef = useRef(null);
  const demoWallet = demoWalletState.wallet;
  const demoError = demoWalletState.error;
  useEffect(() => {
    Promise.all([api.get("/wallet"), api.get("/wallet/transactions"), api.get("/bookings")])
      .then(([w, t, b]) => { setWallet(w.data.wallet); setTransactions(t.data.transactions || []); setBookings(b.data.bookings || []); })
      .catch((err) => setError(err.response?.data?.message || "Could not load wallet"));
  }, []);
  async function pay(id) {
    try {
      await api.post(`/wallet/pay/${id}`);
      window.location.reload();
    } catch (err) { setError(err.response?.data?.message || "Payment failed"); }
  }
  async function addDemoCredits(event) {
    event.preventDefault();
    const amount = Number(demoAmount);
    if (!demoAmount) return;

    if (!localDemoFunding) {
      setDemoFunding(true);
      setError("");
      setDemoWalletState((current) => ({ ...current, error: "" }));
      setDemoMessage("");
      try {
        const nextDemoWallet = addDemoWalletCredit(
          localStorage,
          user?._id,
          demoWallet,
          amount,
          {
            id: globalThis.crypto.randomUUID(),
            createdAt: new Date().toISOString(),
          }
        );
        setDemoWalletState({ wallet: nextDemoWallet, error: "" });
        setDemoMessage(
          `PKR ${amount.toLocaleString()} simulated credits added to this browser only`
        );
        setDemoAmount("");
      } catch (demoWalletError) {
        setDemoWalletState((current) => ({
          ...current,
          error: demoWalletError.message,
        }));
      } finally {
        setDemoFunding(false);
      }
      return;
    }

    if (!demoRequestRef.current || demoRequestRef.current.amount !== amount) {
      demoRequestRef.current = { amount, key: globalThis.crypto.randomUUID() };
    }

    const { key } = demoRequestRef.current;
    setDemoFunding(true);
    setError("");
    setDemoMessage("");
    try {
      const { data } = await api.post(
        "/wallet/demo/fund",
        { amount },
        { headers: { "Idempotency-Key": key } }
      );
      setWallet(data.wallet);
      setTransactions((current) => [
        data.transaction,
        ...current.filter((transaction) => transaction._id !== data.transaction._id),
      ]);
      setDemoMessage(data.message);
      if (demoRequestRef.current?.key === key) demoRequestRef.current = null;
    } catch (err) {
      setError(err.response?.data?.message || "Could not add demo wallet credits");
    } finally {
      setDemoFunding(false);
    }
  }
  const payable = bookings.filter((b) => b.status !== "Completed" && b.status !== "Cancelled" && b.paymentStatus !== "Paid");
  return (
    <div className="dashboard page"><div className="page-heading"><div><span className="eyebrow">SIMULATED WALLET</span><h1>Wallet</h1></div></div>
      {error && <div className="alert error">{error}</div>}
      {demoMessage && <div className="alert success">{demoMessage}</div>}
      <div className="wallet-hero"><span>AVAILABLE BALANCE</span><strong>PKR {Number(wallet?.balance || 0).toLocaleString()}</strong><small>Funds are managed by the existing backend.</small></div>
      {!localDemoFunding && (
        <div className="wallet-hero demo-wallet-hero">
          <span>SIMULATED BALANCE · NOT REAL MONEY</span>
          <strong>PKR {Number(demoWallet?.balance || 0).toLocaleString()}</strong>
          <small>
            Browser-only demo credits. They are separate from your Sahulat wallet
            and cannot pay bookings, be transferred, or be withdrawn.
          </small>
        </div>
      )}
      <section>
        <SectionTitle title="Demo wallet credits" />
        <p>
          {localDemoFunding
            ? "Local demo credits only. These credits are not real money."
            : `Add simulated credits to this browser only. The demo balance is capped at PKR ${DEMO_WALLET_BALANCE_LIMIT.toLocaleString()}.`}
        </p>
        {demoError && <div className="alert error" role="alert">{demoError}</div>}
        <form onSubmit={addDemoCredits}>
          <fieldset
            className="role-options"
            aria-label="Choose a demo credit amount"
          >
            {DEMO_CREDIT_AMOUNTS.map((amount) => (
              <label key={amount}>
                <input
                  type="radio"
                  name="demoAmount"
                  value={amount}
                  checked={demoAmount === String(amount)}
                  disabled={
                    demoFunding ||
                    (!localDemoFunding &&
                      Number(demoWallet?.balance || 0) + amount >
                        DEMO_WALLET_BALANCE_LIMIT)
                  }
                  onChange={(event) => setDemoAmount(event.target.value)}
                />
                PKR {amount.toLocaleString()}
              </label>
            ))}
          </fieldset>
          <button
            className="button"
            type="submit"
            disabled={
              !demoAmount ||
              demoFunding ||
              (!localDemoFunding && !demoWallet)
            }
          >
            {demoFunding
              ? "Adding demo credits..."
              : localDemoFunding
                ? "Add demo credits"
                : "Add simulated credits"}
          </button>
        </form>
      </section>
      {!localDemoFunding && demoWallet?.transactions.length > 0 && (
        <>
          <SectionTitle title="Browser-only demo credits" />
          {demoWallet.transactions.map((transaction) => (
            <div className="transaction-row" key={transaction.id}>
              <div>
                <b>SIMULATED CREDIT · NOT REAL MONEY</b>
                <small>{new Date(transaction.createdAt).toLocaleString()}</small>
              </div>
              <strong>PKR {transaction.amount.toLocaleString()}</strong>
              <span className="status">Demo only</span>
            </div>
          ))}
        </>
      )}
      <SectionTitle title="Pay a booking" />
      {payable.length ? payable.map((b) => <div className="transaction-row" key={b._id}><div><b>{b.trackingNumber}</b><small>{b.service?.name}</small></div><strong>PKR {Number(b.amount).toLocaleString()}</strong><button className="button button-small" onClick={() => pay(b._id)}>Pay</button></div>) : <div className="empty-card">No eligible unpaid bookings.</div>}
      <SectionTitle title="Transaction history" />
      {transactions.length ? transactions.map((t) => <div className="transaction-row" key={t._id}><div><b>{t.receiptNumber || (t.type === "topup" ? "DEMO WALLET CREDIT" : "Wallet transaction")}</b><small>{t.description}</small></div><strong>PKR {Number(t.amount).toLocaleString()}</strong><span className="status">{t.status}</span></div>) : <div className="empty-card">No transactions yet.</div>}
    </div>
  );
}
