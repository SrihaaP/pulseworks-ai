
import { useEffect, useRef, useState } from "react";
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
  RefreshCw,
} from "lucide-react";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/externalApi";
import { socket } from "../services/socketClient";

const MAX_NOTIFICATION_ITEMS = 50;

function mergeNotifications(current, incoming) {
  const notificationsById = new Map(
    current.map((notification) => [notification.id, notification])
  );

  for (const notification of incoming) {
    if (notification?.id) {
      notificationsById.set(notification.id, {
        ...notificationsById.get(notification.id),
        ...notification,
      });
    }
  }

  return [...notificationsById.values()]
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, MAX_NOTIFICATION_ITEMS);
}

function reconcileNotifications(response, liveNotifications) {
  if (
    !Array.isArray(response?.notifications) ||
    !Number.isInteger(response.unreadCount) ||
    response.unreadCount < 0
  ) {
    throw new Error("The notification response was invalid.");
  }

  const responseIds = new Set(
    response.notifications.map((notification) => notification.id)
  );
  const liveNotInResponse = [...liveNotifications.values()].filter(
    (notification) =>
      !responseIds.has(notification.id) && !notification.isRead
  );

  return {
    notifications: mergeNotifications(
      response.notifications,
      liveNotInResponse
    ),
    unreadCount: response.unreadCount + liveNotInResponse.length,
  };
}

function formatNotificationTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  return date.toLocaleString();
}

function Navbar({
  activePage = "Overview",
  onMenuClick,
  searchValue = "",
  onSearchChange = () => {},
  currentUser,
  onSignOut,
}) {
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [activeModal, setActiveModal] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationReloadKey, setNotificationReloadKey] = useState(0);
  const [markingNotificationId, setMarkingNotificationId] = useState(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const notificationsRef = useRef(new Map());
  const liveNotificationsRef = useRef(new Map());
  const notificationEventCountRef = useRef(0);

  const displayName = currentUser?.displayName || "User";
  const userRole = currentUser?.role || "Member";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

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

  const confirmSignOut = async () => {
    try {
      setSigningOut(true);
      await onSignOut();
      closeAll();
    } catch (error) {
      window.alert(error.message || "Unable to sign out.");
    } finally {
      setSigningOut(false);
    }
  };

  useEffect(() => {
    const handleNotification = (notification) => {
      if (!notification?.id) return;

      const existing = notificationsRef.current.get(notification.id);
      const updatedNotification = existing
        ? {
            ...existing,
            ...notification,
            isRead: existing.isRead || notification.isRead,
          }
        : notification;

      liveNotificationsRef.current.set(
        notification.id,
        updatedNotification
      );

      const nextNotifications = mergeNotifications(
        [...notificationsRef.current.values()],
        [updatedNotification]
      );
      notificationsRef.current = new Map(
        nextNotifications.map((item) => [item.id, item])
      );
      setNotifications(nextNotifications);

      if (!existing && !updatedNotification.isRead) {
        notificationEventCountRef.current += 1;
        setUnreadCount((count) => count + 1);
      }
    };

    socket.on("notification", handleNotification);

    return () => {
      socket.off("notification", handleNotification);
    };
  }, []);

  useEffect(() => {
    let isActive = true;

    fetchNotifications()
      .then((response) => {
        const result = reconcileNotifications(
          response,
          liveNotificationsRef.current
        );

        if (!isActive) return;

        notificationsRef.current = new Map(
          result.notifications.map((item) => [item.id, item])
        );
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
      })
      .catch((error) => {
        if (isActive) {
          setNotificationsError(
            error.message || "Unable to load notifications."
          );
        }
      })
      .finally(() => {
        if (isActive) {
          setNotificationsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [notificationReloadKey]);

  const retryNotifications = () => {
    setNotificationsLoading(true);
    setNotificationsError("");
    setNotificationReloadKey((key) => key + 1);
  };

  const storeNotification = (notification) => {
    notificationsRef.current.set(notification.id, notification);
    if (liveNotificationsRef.current.has(notification.id)) {
      liveNotificationsRef.current.set(notification.id, notification);
    }

    const nextNotifications = mergeNotifications(
      [...notificationsRef.current.values()],
      []
    );
    notificationsRef.current = new Map(
      nextNotifications.map((item) => [item.id, item])
    );
    setNotifications(nextNotifications);
  };

  const handleMarkNotificationRead = async (notificationId) => {
    const notification = notificationsRef.current.get(notificationId);

    if (
      !notification ||
      notification.isRead ||
      markingNotificationId ||
      isMarkingAll
    ) {
      return;
    }

    setMarkingNotificationId(notificationId);
    setNotificationsError("");
    storeNotification({ ...notification, isRead: true });
    setUnreadCount((count) => Math.max(0, count - 1));

    try {
      const updatedNotification = await markNotificationRead(notificationId);
      storeNotification({ ...updatedNotification, isRead: true });
    } catch (error) {
      storeNotification({ ...notification, isRead: false });
      setUnreadCount((count) => count + 1);
      setNotificationsError(
        error.message || "Unable to mark the notification as read."
      );
    } finally {
      setMarkingNotificationId(null);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (isMarkingAll || markingNotificationId || unreadCount === 0) return;

    const previousUnreadCount = unreadCount;
    const eventCountAtStart = notificationEventCountRef.current;
    const previousNotifications = [...notificationsRef.current.values()];

    setIsMarkingAll(true);
    setNotificationsError("");
    const optimisticNotifications = previousNotifications.map(
      (notification) => ({ ...notification, isRead: true })
    );
    notificationsRef.current = new Map(
      optimisticNotifications.map((item) => [item.id, item])
    );
    for (const notification of optimisticNotifications) {
      if (liveNotificationsRef.current.has(notification.id)) {
        liveNotificationsRef.current.set(notification.id, notification);
      }
    }
    setNotifications(optimisticNotifications);
    setUnreadCount(0);

    try {
      await markAllNotificationsRead();
    } catch (error) {
      const unreadIds = new Set(
        previousNotifications
          .filter((notification) => !notification.isRead)
          .map((notification) => notification.id)
      );
      const restoredNotifications = [...notificationsRef.current.values()].map(
        (notification) => ({
          ...notification,
          isRead: unreadIds.has(notification.id)
            ? false
            : notification.isRead,
        })
      );
      notificationsRef.current = new Map(
        restoredNotifications.map((item) => [item.id, item])
      );
      setNotifications(restoredNotifications);
      setUnreadCount(
        previousUnreadCount +
          notificationEventCountRef.current -
          eventCountAtStart
      );
      setNotificationsError(
        error.message || "Unable to mark notifications as read."
      );
      setIsMarkingAll(false);
      return;
    }

    try {
      const response = await fetchNotifications();
      const result = reconcileNotifications(
        response,
        liveNotificationsRef.current
      );
      notificationsRef.current = new Map(
        result.notifications.map((item) => [item.id, item])
      );
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      setNotificationsError(
        error.message || "Notifications were read, but could not be refreshed."
      );
    } finally {
      setIsMarkingAll(false);
    }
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

          <div className="navbar-dropdown-container">
            <button
              type="button"
              className="icon-button notification-button"
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : "Notifications"
              }
              onClick={() => toggleDropdown("notifications")}
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span className="notification-count">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {activeDropdown === "notifications" && (
              <div
                className="navbar-dropdown notification-dropdown"
                aria-label="Notifications"
              >
                <div className="dropdown-heading">
                  <strong>Notifications</strong>
                  <button
                    type="button"
                    className="notification-mark-all"
                    onClick={handleMarkAllNotificationsRead}
                    disabled={
                      unreadCount === 0 ||
                      isMarkingAll ||
                      markingNotificationId !== null
                    }
                    aria-label="Mark all notifications as read"
                    title="Mark all as read"
                  >
                    <CheckCheck size={16} />
                  </button>
                </div>

                {notificationsLoading && notifications.length === 0 && (
                  <p className="notification-state" role="status">
                    Loading notifications...
                  </p>
                )}

                {notificationsError && (
                  <div className="notification-error" role="alert">
                    <span>{notificationsError}</span>
                    <button
                      type="button"
                      onClick={retryNotifications}
                      disabled={notificationsLoading}
                      aria-label="Retry loading notifications"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                )}

                {!notificationsLoading &&
                  !notificationsError &&
                  notifications.length === 0 && (
                    <p className="notification-state">
                      You have no notifications.
                    </p>
                  )}

                {notifications.map((notification) => (
                  <div
                    className={`notification-item ${
                      notification.isRead ? "is-read" : "is-unread"
                    }`}
                    key={notification.id}
                  >
                    <span
                      className="notification-indicator"
                      aria-hidden="true"
                    />
                    <div className="notification-copy">
                      <strong>
                        {notification.type === "task.created"
                          ? "Task created"
                          : notification.type === "task.updated"
                            ? "Task updated"
                            : notification.type === "task.deleted"
                              ? "Task deleted"
                              : "Workspace update"}
                      </strong>
                      <p>{notification.message}</p>
                      <small>
                        {formatNotificationTime(notification.createdAt)}
                      </small>
                    </div>
                    {!notification.isRead && (
                      <button
                        type="button"
                        className="notification-mark-read"
                        onClick={() =>
                          handleMarkNotificationRead(notification.id)
                        }
                        disabled={
                          isMarkingAll ||
                          markingNotificationId === notification.id
                        }
                        aria-label="Mark notification as read"
                        title="Mark as read"
                      >
                        <CheckCheck size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="profile-divider" />

          <div className="navbar-dropdown-container">
            <button
              type="button"
              className="profile-button"
              onClick={() => toggleDropdown("profile")}
            >
              <span className="profile-avatar">{initials}</span>

              <span className="profile-details">
                <strong>{displayName}</strong>
                <small>{userRole}</small>
              </span>

              <ChevronDown size={16} className="profile-chevron" />
            </button>

            {activeDropdown === "profile" && (
              <div className="navbar-dropdown profile-dropdown">
                <div className="profile-dropdown-header">
                  <span className="profile-avatar">{initials}</span>
                  <div>
                    <strong>{displayName}</strong>
                    <small>{userRole}</small>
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
                  <strong>{displayName}</strong>
                </div>

                <div className="profile-info-row">
                  <span>Email</span>
                  <strong>{currentUser?.email || "Not available"}</strong>
                </div>

                <div className="profile-info-row">
                  <span>Role</span>
                  <strong>{userRole}</strong>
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
                  Are you sure you want to sign out of your workspace?
                </p>

                <div className="navbar-modal-actions">
                  <button
                    type="button"
                    className="navbar-modal-secondary"
                    onClick={closeAll}
                    disabled={signingOut}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="navbar-modal-primary"
                    onClick={confirmSignOut}
                    disabled={signingOut}
                  >
                    {signingOut ? "Signing out..." : "Continue"}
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
