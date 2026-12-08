import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { useNotifications } from "../context/useNotifications";

export default function Layout() {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutDialog, setLogoutDialog] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("sahulat_theme") === "dark");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const profileMenuRef = useRef(null);
  const logoutDialogRef = useRef(null);
  const cancelLogoutRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("sahulat_theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    function closeOutside(event) {
      if (!profileMenuRef.current?.contains(event.target)) {
        setProfileOpen(false);
      }
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setProfileOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!logoutDialog) return undefined;

    previousFocusRef.current = document.activeElement;
    cancelLogoutRef.current?.focus();
    function manageDialogKeys(event) {
      if (event.key === "Escape" && !loggingOut) {
        setLogoutDialog(false);
      } else if (event.key === "Tab") {
        const controls = logoutDialogRef.current?.querySelectorAll(
          "button:not(:disabled)"
        );
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", manageDialogKeys);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", manageDialogKeys);
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [logoutDialog, loggingOut]);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
    } catch (error) {
      setLogoutError(
        error.response?.data?.message ||
          "Your local session was cleared, but the server could not confirm logout."
      );
    } finally {
      setLoggingOut(false);
      setMenu(false);
      setProfileOpen(false);
      setLogoutDialog(false);
      navigate("/login", { replace: true });
    }
  }

  const dashboard = user?.role === "admin" ? "/admin" : user?.role === "provider" ? "/provider" : "/account";
  const unreadLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/" onClick={() => setMenu(false)}>
          <span className="brand-mark">S</span>
          <span>SAHULAT</span>
        </Link>
        <nav className={menu ? "nav-links open" : "nav-links"}>
          <NavLink to="/services" onClick={() => setMenu(false)}>Services</NavLink>
          <NavLink to="/demo-access" onClick={() => setMenu(false)}>Demo Access</NavLink>
          {user?.role === "customer" && <NavLink to="/account/bookings" onClick={() => setMenu(false)}>My bookings</NavLink>}
          {user?.role === "customer" && <NavLink to="/account/wallet" onClick={() => setMenu(false)}>Wallet</NavLink>}
          {user && <NavLink to={dashboard} onClick={() => setMenu(false)}>Dashboard</NavLink>}
          {!user && <NavLink to="/login" onClick={() => setMenu(false)}>Sign in</NavLink>}
        </nav>
        <div className="topbar-actions">
          {user && (
            <Link
              className="icon-button notification-button"
              to="/notifications"
              aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
            >
              <Bell size={19} />
              {unreadCount > 0 && <span className="notification-badge">{unreadLabel}</span>}
            </Link>
          )}
          <button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {user ? (
            <div className="profile-menu-wrap" ref={profileMenuRef}>
              <button
                className="profile-button"
                type="button"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label={`Open ${user.name}'s profile menu`}
                onClick={() => setProfileOpen((current) => !current)}
              >
                <span className="profile-avatar">{user.name?.[0]?.toUpperCase() || "U"}</span>
                <b>{user.name}</b>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {profileOpen && (
                <div className="profile-menu" role="menu" aria-label="Profile menu">
                  <div className="profile-menu-heading">
                    <strong>{user.name}</strong>
                    <span>{user.role}</span>
                  </div>
                  <Link role="menuitem" to={dashboard} onClick={() => setProfileOpen(false)}>
                    Dashboard
                  </Link>
                  {user.role === "customer" && (
                    <Link role="menuitem" to="/account/wallet" onClick={() => setProfileOpen(false)}>
                      Wallet
                    </Link>
                  )}
                  <Link role="menuitem" to="/notifications" onClick={() => setProfileOpen(false)}>
                    Notifications{unreadCount > 0 ? ` (${unreadLabel})` : ""}
                  </Link>
                  <Link role="menuitem" to="/feedback" onClick={() => setProfileOpen(false)}>
                    Send feedback
                  </Link>
                  <button
                    className="profile-logout"
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setLogoutDialog(true);
                    }}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link className="button button-small" to="/register">Join Sahulat</Link>
          )}
          <button className="icon-button menu-button" onClick={() => setMenu(!menu)} aria-label="Menu">
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {logoutError && <div className="alert error logout-alert" role="alert">{logoutError}</div>}
      <main><Outlet /></main>
      <footer>
        <div className="brand footer-brand"><span className="brand-mark">S</span><span>SAHULAT</span></div>
        <p>Reliable help, closer to home.</p>
        <span>Pakistan · 2026</span>
      </footer>
      {logoutDialog && (
        <div
          className="logout-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loggingOut) {
              setLogoutDialog(false);
            }
          }}
        >
          <section
            className="logout-dialog"
            ref={logoutDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            aria-describedby="logout-description"
          >
            <span className="logout-dialog-icon"><LogOut size={21} /></span>
            <h2 id="logout-title">Sign out of Sahulat?</h2>
            <p id="logout-description">
              You can sign back in any time. Your account and activity will be right here.
            </p>
            <div className="logout-dialog-actions">
              <button
                className="button-ghost"
                type="button"
                ref={cancelLogoutRef}
                onClick={() => setLogoutDialog(false)}
                disabled={loggingOut}
              >
                Stay signed in
              </button>
              <button
                className="button"
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                {loggingOut ? "Signing out..." : "Yes, sign out"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
