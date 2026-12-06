
import { useEffect, useMemo, useState } from "react";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import SystemBanner from "./components/SystemBanner";
import TaskForm from "./components/TaskForm";
import TaskCard from "./components/TaskCard";
import ActivityFeed from "./components/ActivityFeed";
import WorkspaceChat from "./components/WorkspaceChat";
import Tasks from "./pages/Tasks";
import Projects from "./pages/Projects";
import Team from "./pages/Team";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import ExternalTasks from "./pages/ExternalTasks";
import Auth from "./components/Auth";
import {
  getCurrentUser,
  fetchTasks,
  createTask,
  updateTask,
  deleteTask,
  logoutUser,
  fetchWorkspaces,
} from "./services/externalApi";
import { Plus, Search } from "lucide-react";
import { socket, connectSocket, disconnectSocket } from "./services/socketClient";

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [tasks, setTasks] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [workspaces, setWorkspaces] = useState([]);
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState(null);
  const [workspaceError, setWorkspaceError] = useState("");

  useEffect(() => {
    let isActive = true;

    const restoreSession = async () => {
      try {
        const result = await getCurrentUser();

        if (!isActive) return;

        setCurrentUser(result.user);

        const userTasks = await fetchTasks();

        if (isActive) {
          setTasks(userTasks);
        }
      } catch {
        if (isActive) {
          setCurrentUser(null);
          setTasks([]);
        }
      } finally {
        if (isActive) {
          setIsCheckingAuth(false);
        }
      }
    };

    restoreSession();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return undefined;

    let isActive = true;

    fetchWorkspaces()
      .then((availableWorkspaces) => {
        if (
          !Array.isArray(availableWorkspaces) ||
          !availableWorkspaces.every(
            (workspace) =>
              typeof workspace.id === "string" &&
              typeof workspace.name === "string" &&
              typeof workspace.isPersonal === "boolean"
          )
        ) {
          throw new Error("The workspace response was invalid.");
        }

        if (!isActive) return;

        setWorkspaces(availableWorkspaces);
        const preferredWorkspace =
          availableWorkspaces.find((workspace) => !workspace.isPersonal) ||
          availableWorkspaces.find(
            (workspace) => workspace.id === currentUser.id
          );
        setCurrentWorkspaceId(preferredWorkspace?.id || currentUser.id);
      })
      .catch((error) => {
        if (isActive) {
          setWorkspaceError(
            error.message || "Unable to load your workspaces."
          );
        }
      });

    return () => {
      isActive = false;
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      disconnectSocket();
      return undefined;
    }

    const handleConnect = () => {
      console.info("Authenticated Socket.io connection established.");
    };

    const handleConnectionError = (error) => {
      console.error("Socket.io connection failed:", error.message);
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectionError);

    try {
      connectSocket();
    } catch (error) {
      console.error("Unable to start the Socket.io connection:", error);
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectionError);
      disconnectSocket();
    };
  }, [currentUser]);

  const handleLogin = async (user) => {
    setWorkspaces([]);
    setCurrentWorkspaceId(user.id);
    setWorkspaceError("");
    setCurrentUser(user);

    try {
      const userTasks = await fetchTasks();
      setTasks(userTasks);
    } catch (error) {
      setTasks([]);
      throw error;
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } finally {
      setCurrentUser(null);
      setTasks([]);
      setWorkspaces([]);
      setCurrentWorkspaceId(null);
      setWorkspaceError("");
      setShowForm(false);
      setActivePage("Overview");
      setSearchQuery("");
      setFilterStatus("All");
    }
  };

  const stats = useMemo(
    () => ({
      total: tasks.length,
      completed: tasks.filter((task) => task.status === "Completed").length,
      inProgress: tasks.filter((task) => task.status === "In Progress").length,
      pending: tasks.filter((task) => task.status === "Pending").length,
    }),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch =
        `${task.title} ${task.description || ""}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase());

      const matchesStatus =
        filterStatus === "All" || task.status === filterStatus;

      return matchesSearch && matchesStatus;
    });
  }, [tasks, searchQuery, filterStatus]);

  const handleAddTask = async (newTask) => {
    try {
      const { id, assignee, ...taskData } = newTask;
      const savedTask = await createTask(taskData);

      setTasks((previous) => [savedTask, ...previous]);
      setShowForm(false);

      return true;
    } catch (error) {
      window.alert(error.message || "Unable to create task.");
      return false;
    }
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      const updatedTask = await updateTask(taskId, {
        status: newStatus,
      });

      setTasks((previous) =>
        previous.map((task) =>
          task.id === taskId ? updatedTask : task
        )
      );
    } catch (error) {
      window.alert(error.message || "Unable to update task.");
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      await deleteTask(taskId);

      setTasks((previous) =>
        previous.filter((task) => task.id !== taskId)
      );
    } catch (error) {
      window.alert(error.message || "Unable to delete task.");
    }
  };

  const handleImportTasks = async (newTasks) => {
    let importedCount = 0;

    for (const task of newTasks) {
      try {
        const { id, assignee, ...taskData } = task;
        const savedTask = await createTask(taskData);

        setTasks((previous) => [savedTask, ...previous]);
        importedCount += 1;
      } catch (error) {
        // Skip tasks that the backend rejects.
      }
    }

    setActivePage("Tasks");
    return importedCount;
  };

  const renderOverview = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Workspace Overview</h1>
          <p>Monitor your workspace activity and manage your tasks.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => setShowForm(true)}
        >
          <Plus size={17} />
          Create Task
        </button>
      </div>

      <div className="task-summary-grid">
        <div className="task-summary-card">
          <span>Total Tasks</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="task-summary-card">
          <span>In Progress</span>
          <strong>{stats.inProgress}</strong>
        </div>

        <div className="task-summary-card">
          <span>Completed</span>
          <strong>{stats.completed}</strong>
        </div>

        <div className="task-summary-card">
          <span>Pending</span>
          <strong>{stats.pending}</strong>
        </div>
      </div>

      <ActivityFeed currentUser={currentUser} />

      <WorkspaceChat
        key={currentWorkspaceId || currentUser.id}
        workspaceId={currentWorkspaceId || currentUser.id}
        currentUserId={currentUser.id}
      />

      <div className="tasks-section">
        <div className="tasks-section-heading">
          <div>
            <h2>Recent Tasks</h2>
            <p>Track and manage your latest workspace activities.</p>
          </div>
        </div>

        <div className="tasks-toolbar">
          <div className="tasks-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <select
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
          >
            <option value="All">All Tasks</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
        </div>

        <div className="tasks-list">
          {filteredTasks.length > 0 ? (
            filteredTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onStatusChange={handleStatusChange}
                onDeleteTask={handleDeleteTask}
              />
            ))
          ) : (
            <div className="empty-state">
              <h3>No tasks found</h3>
              <p>Try changing your search or filter.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );

  const renderPage = () => {
    switch (activePage) {
      case "Tasks":
        return (
          <Tasks
            tasks={tasks}
            onStatusChange={handleStatusChange}
            onDeleteTask={handleDeleteTask}
            onCreateTask={() => setShowForm(true)}
          />
        );

      case "Projects":
        return <Projects />;

      case "Team":
        return <Team />;

      case "Analytics":
        return <Analytics tasks={tasks} />;

      case "Settings":
        return <Settings />;

      case "External API":
        return <ExternalTasks onImportTasks={handleImportTasks} />;

      case "Overview":
      default:
        return renderOverview();
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h2>PulseWorks</h2>
          <p>Checking your session...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        taskCount={tasks.length}
        workspaces={workspaces}
        currentWorkspaceId={currentWorkspaceId || currentUser.id}
        onWorkspaceChange={setCurrentWorkspaceId}
        workspaceError={workspaceError}
      />

      <main className="main-content">
        <Navbar
          activePage={activePage}
          onMenuClick={() => setSidebarOpen(true)}
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          currentUser={currentUser}
          onSignOut={handleSignOut}
        />

        <div className="dashboard-content">
          <SystemBanner />
          {renderPage()}
        </div>
      </main>

      {showForm && (
        <TaskForm
          onClose={() => setShowForm(false)}
          onAddTask={handleAddTask}
        />
      )}
    </div>
  );
}

export default App;
