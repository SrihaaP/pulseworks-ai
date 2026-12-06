
import {
  LayoutDashboard,
  ListTodo,
  BarChart3,
  Settings,
  Users,
  FolderKanban,
  X,
  Zap,
  ChevronDown,
  CloudDownload,
} from "lucide-react";
import { useState } from "react";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Tasks", icon: ListTodo },
  { label: "Projects", icon: FolderKanban },
  { label: "Team", icon: Users },
  { label: "Analytics", icon: BarChart3 },
  { label: "External API", icon: CloudDownload },
];

function Sidebar({
  activePage,
  onNavigate,
  isOpen,
  onClose,
  taskCount,
  workspaces = [],
  currentWorkspaceId,
  onWorkspaceChange,
  workspaceError = "",
}) {
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const currentWorkspace = workspaces.find(
    (workspace) => workspace.id === currentWorkspaceId
  );

  const handleNavigation = (page) => {
    onNavigate(page);
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <button
          className="sidebar-overlay"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside className={`sidebar ${isOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand-mark">
            <Zap size={21} fill="currentColor" />
          </div>

          <div className="brand-copy">
            <strong>PulseWorks</strong>
            <span>AI WORKSPACE</span>
          </div>

          <button
            className="sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-switcher-container">
          <button
            type="button"
            className="workspace-switcher"
            aria-expanded={workspaces.length > 1 && workspaceMenuOpen}
            aria-haspopup={workspaces.length > 1 ? "menu" : undefined}
            onClick={() => {
              if (workspaces.length > 1) {
                setWorkspaceMenuOpen((isOpen) => !isOpen);
              }
            }}
          >
            <span className="workspace-avatar">
              {(currentWorkspace?.name || "P").slice(0, 1).toUpperCase()}
            </span>

            <span className="workspace-switcher-copy">
              <small>WORKSPACE</small>
              <strong>
                {currentWorkspace?.name || "PulseWorks HQ"}
              </strong>
            </span>

            <ChevronDown size={16} />
          </button>

          {workspaceMenuOpen && workspaces.length > 1 && (
            <div className="workspace-switcher-menu" role="menu">
              {workspaces.map((workspace) => (
                <button
                  type="button"
                  role="menuitem"
                  key={workspace.id}
                  className={
                    workspace.id === currentWorkspaceId ? "active" : ""
                  }
                  onClick={() => {
                    onWorkspaceChange?.(workspace.id);
                    setWorkspaceMenuOpen(false);
                  }}
                >
                  {workspace.name}
                  {workspace.isPersonal ? " (Personal)" : ""}
                </button>
              ))}
            </div>
          )}
        </div>

        {workspaceError && (
          <p className="workspace-switcher-error" role="alert">
            {workspaceError}
          </p>
        )}

        <div className="sidebar-section-label">
          WORKSPACE MENU
        </div>

        <nav className="sidebar-nav">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`sidebar-link ${
                activePage === label ? "active" : ""
              }`}
              onClick={() => handleNavigation(label)}
            >
              <Icon size={19} strokeWidth={1.9} />

              <span>{label}</span>

              {label === "Tasks" && (
                <span className="nav-count">{taskCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-help-card">
          <div className="help-icon">
            <Zap size={17} />
          </div>

          <strong>Work smarter</strong>
          <p>
            Keep your projects moving with PulseWorks AI.
          </p>
          <span>Workspace tools</span>
        </div>

        <div className="sidebar-bottom">
          <button
            className={`sidebar-link ${
              activePage === "Settings" ? "active" : ""
            }`}
            onClick={() => handleNavigation("Settings")}
          >
            <Settings size={19} />
            <span>Settings</span>
          </button>

          <div className="sidebar-user">
            <span className="sidebar-user-avatar">SP</span>

            <span className="sidebar-user-copy">
              <strong>Srihaa P</strong>
              <small>Administrator</small>
            </span>

            <span className="user-status" />
          </div>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
