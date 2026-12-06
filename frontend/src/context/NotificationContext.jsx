import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import api from "../services/api";
import { useAuth } from "./useAuth";
import { NotificationContext } from "./NotificationState";

export function NotificationProvider({ children }) {
  const { user, loading } = useAuth();
  const [snapshot, setSnapshot] = useState({
    userId: null,
    notifications: [],
    unreadCount: 0,
    error: "",
  });
  const generation = useRef(0);
  const userId = user?._id;

  const refresh = useCallback(async function () {
    if (!userId) {
      return [];
    }

    const requestGeneration = generation.current;
    try {
      const { data } = await api.get("/notifications");
      if (requestGeneration === generation.current) {
        setSnapshot({
          userId,
          notifications: data.notifications || [],
          unreadCount: Number(data.unreadCount) || 0,
          error: "",
        });
      }
      return data.notifications || [];
    } catch (requestError) {
      if (requestGeneration === generation.current) {
        setSnapshot((current) => ({
          userId,
          notifications:
            current.userId === userId ? current.notifications : [],
          unreadCount: current.userId === userId ? current.unreadCount : 0,
          error:
            requestError.response?.data?.message ||
            "Could not load notifications",
        }));
      }
      throw requestError;
    }
  }, [userId]);

  useEffect(() => {
    generation.current += 1;

    if (loading || !userId) return undefined;

    const token = localStorage.getItem("sahulat_token");
    if (!token) return undefined;

    const socket = io(import.meta.env.VITE_API_URL || "http://localhost:5000", {
      auth: { token },
      withCredentials: true,
      autoConnect: false,
    });

    const reload = function () {
      refresh().catch(function () {});
    };

    socket.on("connect", reload);
    socket.on("notification:new", reload);
    socket.on("connect_error", function () {
      setSnapshot((current) => ({
        userId,
        notifications:
          current.userId === userId ? current.notifications : [],
        unreadCount: current.userId === userId ? current.unreadCount : 0,
        error: "Live notifications disconnected; saved notifications will retry",
      }));
    });
    socket.connect();
    reload();

    return function () {
      generation.current += 1;
      socket.disconnect();
    };
  }, [loading, refresh, userId]);

  const currentSnapshot =
    snapshot.userId === userId
      ? snapshot
      : { notifications: [], unreadCount: 0, error: "" };

  return (
    <NotificationContext.Provider
      value={{
        notifications: currentSnapshot.notifications,
        unreadCount: currentSnapshot.unreadCount,
        error: currentSnapshot.error,
        refresh,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
