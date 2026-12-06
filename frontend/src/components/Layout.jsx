import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Bell, Menu, Moon, Sun, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("sahulat_theme") === "dark");

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("sahulat_theme", dark ? "dark" : "light");
  }, [dark]);

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  const dashboard = user?.role === "admin" ? "/admin" : user?.role === "provider" ? "/provider" : "/account";

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/" onClick={() => setMenu(false)}>
          <span className="brand-mark">S</span>
          <span>SAHULAT</span>
        </Link>
        <nav className={menu ? "nav-links open" : "nav-links"}>
          <NavLink to="/services" onClick={() => setMenu(false)}>Services</NavLink>
          {user?.role === "customer" && <NavLink to="/account/bookings" onClick={() => setMenu(false)}>My bookings</NavLink>}
          {user && <NavLink to={dashboard} onClick={() => setMenu(false)}>Dashboard</NavLink>}
          {!user && <NavLink to="/login" onClick={() => setMenu(false)}>Sign in</NavLink>}
        </nav>
        <div className="topbar-actions">
          {user && (
            <Link className="icon-button" to="/notifications" aria-label="Notifications"><Bell size={19} /></Link>
          )}
          <button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {user ? (
            <button className="profile-button" onClick={handleLogout}>
              <span>{user.name?.[0]?.toUpperCase() || "U"}</span>
              <b>{user.name}</b>
            </button>
          ) : (
            <Link className="button button-small" to="/register">Join Sahulat</Link>
          )}
          <button className="icon-button menu-button" onClick={() => setMenu(!menu)} aria-label="Menu">
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main><Outlet /></main>
      <footer>
        <div className="brand footer-brand"><span className="brand-mark">S</span><span>SAHULAT</span></div>
        <p>Reliable help, closer to home.</p>
        <span>Pakistan · 2026</span>
      </footer>
    </div>
  );
}
