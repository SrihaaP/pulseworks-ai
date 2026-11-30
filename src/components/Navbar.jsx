
import { useState } from "react";
import {
  Bell,
  Search,
  Menu,
  ChevronDown,
  User,
  Settings,
  LogOut,
  CheckCheck,
  X,
} from "lucide-react";

function Navbar({
  activePage = "Overview",
  onMenuClick,
  searchValue = "",
  onSearchChange = () => {},
}) {
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [activeModal, setActiveModal] = useState(null);

  const toggleDropdown = (name) => {
    setActiveDropdown((current) =>
      current === name ? null : name
    );
  };

  const closeAll = () => {
    setActiveDropdown(null);
    setActiveModal(null);
  };

  const handleSignOut = () => {
    setActiveDropdown(null);
    setActiveModal("signout");
  };

  const confirmSignOut = () => {
    setActiveModal(null);
    window.alert(
      "Authentication is not configured yet. Sign out is unavailable in demo mode."
    );
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="mobile-menu-button"
            onClick={onMenuClick}
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </button>

          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{activePage}</strong>
          </div>
        </div>

        <div className="topbar-right">
          <label className="topbar-search">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search workspace..."
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
            />

            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}

            <span className="search-shortcut">⌘ K</span>
          </label>

          {/* Notifications */}
          <div className="navbar-dropdown-container">
            <button
              type="button"
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => toggleDropdown("notifications")}
            >
              <Bell size={19} />
              <span className="notification-dot" />
            </button>

            {activeDropdown === "notifications" && (
              <div className="navbar-dropdown notification-dropdown">
                <div className="dropdown-heading">
                  <strong>Notifications</strong>
                  <CheckCheck size={16} />
                </div>

                <div className="notification-item">
                  <span className="notification-indicator" />
                  <div>
                    <strong>Workspace is ready</strong>
                    <p>Your workspace is active.</p>
                    <small>Just now</small>
                  </div>
                </div>

                <div className="notification-item">
                  <span className="notification-indicator" />
                  <div>
                    <strong>Task management</strong>
                    <p>Track your tasks from the dashboard.</p>
                    <small>Today</small>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="profile-divider" />

          {/* Profile */}
          <div className="navbar-dropdown-container">
            <button
              type="button"
              className="profile-button"
              onClick={() => toggleDropdown("profile")}
            >
              <span className="profile-avatar">SP</span>

              <span className="profile-details">
                <strong>Srihaa P</strong>
                <small>Workspace admin</small>
              </span>

              <ChevronDown
                size={16}
                className="profile-chevron"
              />
            </button>

            {activeDropdown === "profile" && (
              <div className="navbar-dropdown profile-dropdown">
                <div className="profile-dropdown-header">
                  <span className="profile-avatar">SP</span>
                  <div>
                    <strong>Srihaa P</strong>
                    <small>Workspace admin</small>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveDropdown(null);
                    setActiveModal("profile");
                  }}
                >
                  <User size={16} />
                  My profile
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveDropdown(null);
                    setActiveModal("preferences");
                  }}
                >
                  <Settings size={16} />
                  Preferences
                </button>

                <button
                  type="button"
                  className="logout-option"
                  onClick={handleSignOut}
                >
                  <LogOut size={16} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Profile and Preferences Modal */}
      {activeModal && (
        <div
          className="navbar-modal-overlay"
          onClick={closeAll}
        >
          <div
            className="navbar-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="navbar-modal-close"
              onClick={closeAll}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            {activeModal === "profile" && (
              <>
                <div className="navbar-modal-icon">
                  <User size={23} />
                </div>

                <h3>My Profile</h3>
                <p className="navbar-modal-description">
                  Your workspace account information.
                </p>

                <div className="profile-info-row">
                  <span>Full name</span>
                  <strong>Srihaa P</strong>
                </div>

                <div className="profile-info-row">
                  <span>Role</span>
                  <strong>Workspace Admin</strong>
                </div>

                <div className="profile-info-row">
                  <span>Workspace</span>
                  <strong>PulseWorks AI</strong>
                </div>

                <button
                  type="button"
                  className="navbar-modal-primary"
                  onClick={closeAll}
                >
                  Done
                </button>
              </>
            )}

            {activeModal === "preferences" && (
              <>
                <div className="navbar-modal-icon">
                  <Settings size={23} />
                </div>

                <h3>Preferences</h3>
                <p className="navbar-modal-description">
                  Workspace preferences and configuration.
                </p>

                <div className="profile-info-row">
                  <span>Appearance</span>
                  <strong>Light theme</strong>
                </div>

                <div className="profile-info-row">
                  <span>Accent color</span>
                  <strong>Indigo</strong>
                </div>

                <div className="profile-info-row">
                  <span>Environment</span>
                  <strong>Development</strong>
                </div>

                <button
                  type="button"
                  className="navbar-modal-primary"
                  onClick={closeAll}
                >
                  Done
                </button>
              </>
            )}

            {activeModal === "signout" && (
              <>
                <div className="navbar-modal-icon logout-modal-icon">
                  <LogOut size={23} />
                </div>

                <h3>Sign out?</h3>
                <p className="navbar-modal-description">
                  Authentication is not configured yet.
                  This workspace is currently running in demo mode.
                </p>

                <div className="navbar-modal-actions">
                  <button
                    type="button"
                    className="navbar-modal-secondary"
                    onClick={closeAll}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="navbar-modal-primary"
                    onClick={confirmSignOut}
                  >
                    Continue
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default Navbar;
