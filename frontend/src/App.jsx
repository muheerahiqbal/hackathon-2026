import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./routes/ProtectedRoute";
import HomePage from "./pages/HomePage";
import ServicesPage from "./pages/ServicesPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import AuthPage from "./pages/AuthPage";
import GoogleAuthCallback from "./pages/GoogleAuthCallback";
import { BookingHistoryPage, CustomerDashboard, WalletPage } from "./pages/DashboardPages";
import ProviderPage, { ProviderApplyPage } from "./pages/ProviderPage";
import AdminPage, { AdminLoginPage } from "./pages/AdminPage";
import NotificationsPage from "./pages/NotificationsPage";
import ProviderProfilePage from "./pages/ProviderProfilePage";
import FeedbackPage from "./pages/FeedbackPage";
import DemoAccessPage from "./pages/DemoAccessPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="/demo-access" element={<DemoAccessPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:id" element={<ServiceDetailPage />} />
              <Route path="/providers/:providerId" element={<ProviderProfilePage />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/auth/google/callback" element={<GoogleAuthCallback />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/feedback" element={<FeedbackPage />} />
              </Route>
              <Route element={<ProtectedRoute roles={["customer"]} />}>
                <Route path="/account" element={<CustomerDashboard />} />
                <Route path="/account/bookings" element={<BookingHistoryPage />} />
                <Route path="/account/wallet" element={<WalletPage />} />
              </Route>
              <Route element={<ProtectedRoute roles={["provider"]} />}>
                <Route path="/provider" element={<ProviderPage />} />
                <Route path="/provider/apply" element={<ProviderApplyPage />} />
              </Route>
              <Route element={<ProtectedRoute roles={["admin"]} />}>
                <Route path="/admin" element={<AdminPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
}
