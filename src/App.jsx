
import { useMemo, useState } from "react";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import SystemBanner from "./components/SystemBanner";
import TaskForm from "./components/TaskForm";
import TaskCard from "./components/TaskCard";
import Tasks from "./pages/Tasks";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import ExternalTasks from "./pages/ExternalTasks";
import { initialTasks } from "./data/tasks";
import { Plus, Search } from "lucide-react";

function App() {
  const [tasks, setTasks] = useState(initialTasks);
  const [showForm, setShowForm] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");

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

  const handleAddTask = (newTask) => {
    const normalizedTitle = newTask.title
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

    const duplicate = tasks.some(
      (task) =>
        task.title.trim().toLowerCase().replace(/\s+/g, " ") ===
        normalizedTitle
    );

    if (duplicate) {
      return false;
    }

    setTasks((previous) => [newTask, ...previous]);

    setShowForm(false);
    return true;
  };

  const handleStatusChange = (taskId, newStatus) => {
    setTasks((previous) =>
      previous.map((task) =>
        task.id === taskId ? { ...task, status: newStatus } : task
      )
    );
  };

  const handleDeleteTask = (taskId) => {
    setTasks((previous) =>
      previous.filter((task) => task.id !== taskId)
    );
  };

  const handleImportTasks = (newTasks) => {
    const existingIds = new Set(tasks.map((task) => task.id));
    const existingTitles = new Set(
      tasks.map((task) =>
        task.title.trim().toLowerCase().replace(/\s+/g, " ")
      )
    );
    const uniqueTasks = newTasks.filter((task) => {
      const normalizedTitle = task.title
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");

      if (
        existingIds.has(task.id) ||
        existingTitles.has(normalizedTitle)
      ) {
        return false;
      }

      existingIds.add(task.id);
      existingTitles.add(normalizedTitle);
      return true;
    });

    setTasks((previous) => [...uniqueTasks, ...previous]);

    setActivePage("Tasks");
    return uniqueTasks.length;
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

      case "Analytics":
        return <Analytics tasks={tasks} />;

      case "Settings":
        return <Settings />;

      case "External API":
        return <ExternalTasks onImportTasks={handleImportTasks} />;

      default:
        return renderOverview();
    }
  };

  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        taskCount={tasks.length}
      />

      <main className="main-content">
        <Navbar
          activePage={activePage}
          onMenuClick={() => setSidebarOpen(true)}
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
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
