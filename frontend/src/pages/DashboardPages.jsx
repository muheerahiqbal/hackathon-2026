import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CircleDollarSign, Clock3, Star, UserCheck, Users } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

export function CustomerDashboard() {
  const [bookings, setBookings] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api.get("/bookings"), api.get("/wallet")])
      .then(([b, w]) => { setBookings(b.data.bookings || []); setWallet(w.data.wallet); })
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
      <BookingList bookings={bookings.slice(0, 5)} />
    </div>
  );
}

export function BookingHistoryPage() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/bookings").then(({ data }) => setBookings(data.bookings || [])).catch((err) => setError(err.response?.data?.message || "Could not load bookings"));
  }, []);
  return <div className="dashboard page"><div className="page-heading"><div><span className="eyebrow">CUSTOMER ACCOUNT</span><h1>Booking history</h1></div></div>{error && <div className="alert error">{error}</div>}<BookingList bookings={bookings} /></div>;
}

function SectionTitle({ title, link }) {
  return <div className="section-heading compact"><h2>{title}</h2>{link && <Link className="text-link" to={link}>View all</Link>}</div>;
}

function BookingList({ bookings, onRefresh }) {
  const [busy, setBusy] = useState("");
  async function cancel(id) {
    setBusy(id);
    try {
      await api.patch(`/bookings/${id}/status`, { status: "Cancelled" });
      onRefresh?.();
      window.location.reload();
    } catch (err) {
      alert(err.response?.data?.message || "Could not cancel booking");
    } finally {
      setBusy("");
    }
  }
  async function review(booking) {
    const rating = window.prompt("Rate this service from 1 to 5");
    if (!rating) return;
    const comment = window.prompt("Write a short review");
    if (!comment) return;
    setBusy(booking._id);
    try {
      await api.post("/reviews", { bookingId: booking._id, rating: Number(rating), comment });
      window.location.reload();
    } catch (err) {
      alert(err.response?.data?.message || "Could not submit review");
    } finally {
      setBusy("");
    }
  }
  if (!bookings.length) return <div className="empty-card">No bookings yet.</div>;
  return <div className="booking-list">{bookings.map((b) => (
    <article className="booking-row" key={b._id}>
      <div className="booking-icon">{b.service?.name?.slice(0, 2).toUpperCase()}</div>
      <div className="booking-main"><span>{b.trackingNumber}</span><h3>{b.service?.name}</h3><p>{b.provider?.name || "Provider"} · {new Date(b.scheduledAt).toLocaleString()}</p></div>
      <div className="booking-meta"><strong>PKR {Number(b.amount).toLocaleString()}</strong><span className={`status status-${b.status.toLowerCase().replaceAll(" ", "-")}`}>{b.status}</span></div>
      {b.status === "Requested" && <button className="button-ghost" disabled={busy === b._id} onClick={() => cancel(b._id)}>Cancel</button>}
      {b.status === "Completed" && <button className="button-ghost" disabled={busy === b._id} onClick={() => review(b)}>Review</button>}
      {b.status === "Completed" && b.paymentStatus !== "Paid" && <Link className="button button-small" to="/account/wallet">Pay</Link>}
    </article>
  ))}</div>;
}

export function WalletPage() {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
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
  const payable = bookings.filter((b) => b.status !== "Completed" && b.status !== "Cancelled" && b.paymentStatus !== "Paid");
  return (
    <div className="dashboard page"><div className="page-heading"><div><span className="eyebrow">SIMULATED WALLET</span><h1>Wallet</h1></div></div>
      {error && <div className="alert error">{error}</div>}
      <div className="wallet-hero"><span>AVAILABLE BALANCE</span><strong>PKR {Number(wallet?.balance || 0).toLocaleString()}</strong><small>Funds are managed by the existing backend.</small></div>
      <SectionTitle title="Pay a booking" />
      {payable.length ? payable.map((b) => <div className="transaction-row" key={b._id}><div><b>{b.trackingNumber}</b><small>{b.service?.name}</small></div><strong>PKR {Number(b.amount).toLocaleString()}</strong><button className="button button-small" onClick={() => pay(b._id)}>Pay</button></div>) : <div className="empty-card">No eligible unpaid bookings.</div>}
      <SectionTitle title="Payment history" />
      {transactions.length ? transactions.map((t) => <div className="transaction-row" key={t._id}><div><b>{t.receiptNumber}</b><small>{t.description}</small></div><strong>PKR {Number(t.amount).toLocaleString()}</strong><span className="status">{t.status}</span></div>) : <div className="empty-card">No transactions yet.</div>}
    </div>
  );
}
