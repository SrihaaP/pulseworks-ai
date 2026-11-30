
import { useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  MoreHorizontal,
  CheckCircle2,
  Trash2,
} from "lucide-react";

function TaskCard({ task, onStatusChange, onDeleteTask }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const priorityClass = task.priority.toLowerCase().replace(" ", "-");
  const statusClass = task.status.toLowerCase().replace(" ", "-");

  const formattedDate = task.dueDate
    ? new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No due date";

  const handleDelete = () => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${task.title}"?`
    );

    if (confirmed) {
      onDeleteTask(task.id);
    }

    setMenuOpen(false);
  };

  return (
    <article className="task-card">
      <div className="task-card-top">
        <span className={`priority-badge ${priorityClass}`}>
          <span className="priority-dot" />
          {task.priority} priority
        </span>

        <div className="task-menu-container">
          <button
            type="button"
            className="task-more-button"
            aria-label="More task options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((previous) => !previous)}
          >
            <MoreHorizontal size={19} />
          </button>

          {menuOpen && (
            <div className="task-action-menu">
              <button
                type="button"
                onClick={() => {
                  onStatusChange(task.id, "Completed");
                  setMenuOpen(false);
                }}
              >
                <CheckCircle2 size={15} />
                Mark as completed
              </button>

              <button
                type="button"
                className="delete-action"
                onClick={handleDelete}
              >
                <Trash2 size={15} />
                Delete task
              </button>
            </div>
          )}
        </div>
      </div>

      <h3>{task.title}</h3>

      <p className="task-description">
        {task.description || "No description provided."}
      </p>

      <div className="task-card-meta">
        <span className="task-due-date">
          <CalendarDays size={15} />
          {formattedDate}
        </span>

        <span className="task-assignee" title="Assigned to">
          {task.assignee || "SP"}
        </span>
      </div>

      <div className="task-card-divider" />

      <div className="task-card-bottom">
        <span className="task-status-label">STATUS</span>

        <label className={`status-select-wrap ${statusClass}`}>
          <span className="status-indicator" />
          <select
            value={task.status}
            onChange={(event) =>
              onStatusChange(task.id, event.target.value)
            }
            aria-label={`Change status for ${task.title}`}
          >
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
    </article>
  );
}

export default TaskCard;
