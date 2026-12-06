import { useState } from "react";
import api from "../services/api";
import { useNotifications } from "../context/useNotifications";

export default function NotificationsPage() {
  const { notifications, unreadCount, error, refresh } = useNotifications();
  const [actionError, setActionError] = useState("");

  async function markAll() {
    try {
      await api.patch("/notifications/read-all");
      await refresh();
      setActionError("");
    } catch (err) {
      setActionError(err.response?.data?.message || "Could not mark notifications as read");
    }
  }
  async function markOne(id) {
    try {
      await api.patch(`/notifications/${id}/read`);
      await refresh();
      setActionError("");
    } catch (err) {
      setActionError(err.response?.data?.message || "Could not mark notification as read");
    }
  }

  return (
    <div className="dashboard page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">UPDATES · {unreadCount} UNREAD</span>
          <h1>Notifications</h1>
        </div>
        <button
          className="button-ghost"
          onClick={markAll}
          disabled={!unreadCount}
        >
          Mark all read
        </button>
      </div>
      {(error || actionError) && (
        <div className="alert error" role="alert">{actionError || error}</div>
      )}
      {notifications.length ? <div className="notification-list">{notifications.map((n) => (
        <button
          className={n.isRead ? "notification read" : "notification"}
          key={n._id}
          onClick={() => markOne(n._id)}
          aria-label={`${n.isRead ? "Read" : "Unread"} notification: ${n.title}`}
        >
          <span className="notification-dot"></span><div><h3>{n.title}</h3><p>{n.message}</p><small>{new Date(n.createdAt).toLocaleString()}</small></div>
        </button>
      ))}</div> : error ? null : <div className="empty-card">No notifications yet.</div>}
    </div>
  );
}
