import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import api from "../services/api";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data.notifications || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load notifications");
    }
  }
  useEffect(() => {
    load();
    const token = localStorage.getItem("sahulat_token");
    if (!token) return;
    const socket = io(import.meta.env.VITE_API_URL || "http://localhost:5000", {
      auth: { token },
      withCredentials: true,
    });
    socket.on("notification:new", load);
    return () => socket.disconnect();
  }, []);

  async function markAll() {
    await api.patch("/notifications/read-all");
    load();
  }
  async function markOne(id) {
    await api.patch(`/notifications/${id}/read`);
    load();
  }

  return (
    <div className="dashboard page">
      <div className="page-heading"><div><span className="eyebrow">UPDATES</span><h1>Notifications</h1></div><button className="button-ghost" onClick={markAll}>Mark all read</button></div>
      {error && <div className="alert error">{error}</div>}
      {notifications.length ? <div className="notification-list">{notifications.map((n) => (
        <button className={n.isRead ? "notification read" : "notification"} key={n._id} onClick={() => markOne(n._id)}>
          <span className="notification-dot"></span><div><h3>{n.title}</h3><p>{n.message}</p><small>{new Date(n.createdAt).toLocaleString()}</small></div>
        </button>
      ))}</div> : <div className="empty-card">No notifications yet.</div>}
    </div>
  );
}
