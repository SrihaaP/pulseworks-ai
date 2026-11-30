
import "./App.css";
import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  CheckCircle2,
  Clock3,
  ListTodo,
  TrendingUp,
  Filter,
  ArrowUpRight,
  CalendarDays,
} from "lucide-react";

import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import SystemBanner from "./components/SystemBanner";
import TaskCard from "./components/TaskCard";
import TaskForm from "./components/TaskForm";
import { initialTasks } from "./data/tasks";

function App() {
  const [tasks, setTasks] = useState(initialTasks);
  const [showForm, setShowForm] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");

  const currentDate = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  // Dashboard statistics
  const stats = useMemo(
    () => ({
      total: tasks.length,
      completed: tasks.filter(
        (task) => task.status === "Completed"
      ).length,
      inProgress: tasks.filter(
        (task) => task.status === "In Progress"
      ).length,
      pending: tasks.filter(
        (task) => task.status === "Pending"
      ).length,
    }),
    [tasks]
  );

  // Search and status filtering
  const filteredTasks = tasks.filter((task) => {
    const query = searchQuery.trim().toLowerCase();

    const matchesSearch =
      task.title.toLowerCase().includes(query) ||
      (task.description || "").toLowerCase().includes(query);

    const matchesStatus =
      filterStatus === "All" || task.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  // Add task with duplicate validation
  const handleAddTask = (newTask) => {
    const normalizedTitle = newTask.title
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

    const isDuplicate = tasks.some((task) => {
      const existingTitle = task.title
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

      return existingTitle === normalizedTitle;
    });

    if (isDuplicate) {
      return false;
    }

    setTasks((previousTasks) => [newTask, ...previousTasks]);
    setShowForm(false);

    return true;
  };

  // Update task status
  const handleStatusChange = (id, newStatus) => {
    setTasks((previousTasks) =>
      previousTasks.map((task) =>
        task.id === id
          ? { ...task, status: newStatus }
          : task
      )
    );
  };

  // Delete task
  const handleDeleteTask = (id) => {
    setTasks((previousTasks) =>
      previousTasks.filter((task) => task.id !== id)
    );
  };

  const pageDescriptions = {
    Overview: "Here's what's happening across your workspace today.",
    Tasks: "Organize, prioritize, and track your team's work.",
    Analytics: "A quick look at your workspace activity.",
    Settings: "Manage your workspace preferences.",
  };

  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={(page) => {
          setActivePage(page);
          setSidebarOpen(false);
        }}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="main-content">
        <Navbar
          onMenuClick={() => setSidebarOpen(true)}
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <div className="dashboard-content">
          <SystemBanner />

          {/* Welcome Section */}
          <section className="welcome-section">
            <div className="welcome-copy">
              <div className="date-label">
                <CalendarDays size={15} />
                {currentDate}
              </div>

              <h1>
                Good evening, Srihaa
                <span className="welcome-sparkle">.</span>
              </h1>

              <p>
                {pageDescriptions[activePage] ||
                  pageDescriptions.Overview}
              </p>
            </div>

            <button
              className="primary-button"
              onClick={() => setShowForm(true)}
            >
              <Plus size={18} />
              Create task
            </button>
          </section>

          {/* Statistics */}
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Total tasks</span>
                <div className="stat-icon purple">
                  <ListTodo size={20} />
                </div>
              </div>

              <div className="stat-value">{stats.total}</div>

              <div className="stat-bottom">
                <span className="stat-note">
                  All workspace tasks
                </span>
                <span className="stat-trend">
                  <TrendingUp size={14} />
                  Overview
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Completed</span>
                <div className="stat-icon green">
                  <CheckCircle2 size={20} />
                </div>
              </div>

              <div className="stat-value">{stats.completed}</div>

              <div className="stat-bottom">
                <span className="stat-note">
                  Successfully finished
                </span>
                <span className="stat-trend green-text">
                  Completed
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">In progress</span>
                <div className="stat-icon blue">
                  <Clock3 size={20} />
                </div>
              </div>

              <div className="stat-value">{stats.inProgress}</div>

              <div className="stat-bottom">
                <span className="stat-note">
                  Currently being worked on
                </span>
                <span className="stat-trend blue-text">
                  Active
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Pending</span>
                <div className="stat-icon orange">
                  <ArrowUpRight size={20} />
                </div>
              </div>

              <div className="stat-value">{stats.pending}</div>

              <div className="stat-bottom">
                <span className="stat-note">
                  Waiting to be started
                </span>
                <span className="stat-trend orange-text">
                  Upcoming
                </span>
              </div>
            </div>
          </section>

          {/* Workspace Tasks */}
          <section className="workspace-overview">
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  WORKSPACE
                </span>

                <h2>
                  {activePage === "Overview"
                    ? "Recent tasks"
                    : activePage}
                </h2>

                <p>
                  {activePage === "Overview"
                    ? "Stay on top of your team's latest work."
                    : pageDescriptions[activePage] ||
                      "Manage your workspace."}
                </p>
              </div>

              <button
                className="outline-button"
                onClick={() => setShowForm(true)}
              >
                <Plus size={16} />
                New task
              </button>
            </div>

            {/* Search and Filter */}
            <div className="task-toolbar">
              <div className="task-search">
                <Search size={17} />

                <input
                  type="text"
                  placeholder="Search tasks by name or description..."
                  value={searchQuery}
                  onChange={(event) =>
                    setSearchQuery(event.target.value)
                  }
                />
              </div>

              <div className="task-filter">
                <Filter size={16} />

                <select
                  value={filterStatus}
                  onChange={(event) =>
                    setFilterStatus(event.target.value)
                  }
                >
                  <option value="All">All statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            {/* Task Results */}
            <div className="task-results-label">
              <span>
                {filteredTasks.length} tasks
              </span>
              <span>Sorted by recently added</span>
            </div>

            <div className="task-grid">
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
                  <div className="empty-icon">
                    <ListTodo size={27} />
                  </div>

                  <h3>No tasks found</h3>

                  <p>
                    Try changing your search or create a new task.
                  </p>

                  <button
                    className="primary-button"
                    onClick={() => setShowForm(true)}
                  >
                    <Plus size={17} />
                    Create task
                  </button>
                </div>
              )}
            </div>
          </section>

          <footer className="dashboard-footer">
            <span>© 2026 PulseWorks AI</span>
            <span>Designed for focused teamwork.</span>
          </footer>
        </div>
      </main>

      {/* Create Task Modal */}
      {showForm && (
        <TaskForm
          onAddTask={handleAddTask}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
}

export default App;
