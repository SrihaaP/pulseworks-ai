
import { useMemo, useState } from "react";
import { Search, ListTodo, Clock, CheckCircle2, Plus } from "lucide-react";
import TaskCard from "../components/TaskCard";

function Tasks({ tasks = [], onStatusChange, onDeleteTask, onCreateTask }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch = `${task.title} ${task.description || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesFilter =
        filter === "All" || task.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [tasks, search, filter]);

  const completed = tasks.filter(
    (task) => task.status === "Completed"
  ).length;

  const inProgress = tasks.filter(
    (task) => task.status === "In Progress"
  ).length;

  const pending = tasks.filter(
    (task) => task.status === "Pending"
  ).length;

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>Task Management</h1>
          <p>Manage, track and organize all your workspace tasks.</p>
        </div>

        <button className="primary-button" onClick={onCreateTask}>
          <Plus size={17} />
          Create Task
        </button>
      </div>

      <div className="task-summary-grid">
        <div className="task-summary-card">
          <ListTodo size={21} />
          <span>Total Tasks</span>
          <strong>{tasks.length}</strong>
        </div>

        <div className="task-summary-card">
          <Clock size={21} />
          <span>In Progress</span>
          <strong>{inProgress}</strong>
        </div>

        <div className="task-summary-card">
          <CheckCircle2 size={21} />
          <span>Completed</span>
          <strong>{completed}</strong>
        </div>

        <div className="task-summary-card">
          <Clock size={21} />
          <span>Pending</span>
          <strong>{pending}</strong>
        </div>
      </div>

      <div className="tasks-toolbar">
        <div className="tasks-search">
          <Search size={17} />
          <input
            type="text"
            placeholder="Search tasks..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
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
              onStatusChange={onStatusChange}
              onDeleteTask={onDeleteTask}
            />
          ))
        ) : (
          <div className="empty-state">
            <ListTodo size={30} />
            <h3>No tasks found</h3>
            <p>Try changing your search or filter.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default Tasks;
