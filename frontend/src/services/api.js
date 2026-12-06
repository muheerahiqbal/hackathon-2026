import axios from "axios";

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api`,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("sahulat_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("sahulat_token");
      localStorage.removeItem("sahulat_user");
      if (!window.location.pathname.includes("/login")) {
        window.dispatchEvent(new Event("sahulat:unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
