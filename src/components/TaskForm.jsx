
import { useState } from "react";
import {
  X,
  Plus,
  CalendarDays,
  AlertCircle,
} from "lucide-react";
import { taskSchema } from "../schemas/taskSchema";

const initialForm = {
  title: "",
  description: "",
  priority: "Medium",
  status: "Pending",
  dueDate: "",
};

function TaskForm({ onAddTask, onClose }) {
  const [formData, setFormData] = useState(initialForm);
  const [errors, setErrors] = useState({});

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: "",
      ...(name === "title" ? { form: "" } : {}),
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const result = taskSchema.safeParse({
      ...formData,
      title: formData.title.trim().replace(/\s+/g, " "),
    });

    if (!result.success) {
      const fieldErrors = {};

      result.error.issues.forEach((issue) => {
        const fieldName = issue.path[0];

        if (fieldName) {
          fieldErrors[fieldName] = issue.message;
        }
      });

      setErrors(fieldErrors);
      return;
    }

    const wasAdded = onAddTask({
      id: crypto.randomUUID(),
      ...result.data,
      assignee: "SP",
    });

    if (!wasAdded) {
      setErrors({
        form: "This task already exists. Please use a different title.",
      });
      return;
    }

    setFormData(initialForm);
    setErrors({});
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="task-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="section-kicker">WORKSPACE</span>
            <h2 id="task-modal-title">Create a new task</h2>
            <p>Add details and assign a priority to your task.</p>
          </div>

          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close form"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {errors.form && (
            <div className="form-error-banner" role="alert">
              <AlertCircle size={18} />
              <span>{errors.form}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="task-title">
              Task title <span>*</span>
            </label>

            <input
              id="task-title"
              name="title"
              value={formData.title}
              onChange={handleChange}
              placeholder="e.g. Prepare project presentation"
              maxLength={80}
              aria-invalid={Boolean(errors.title)}
            />

            {errors.title && (
              <small className="field-error">{errors.title}</small>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="task-description">Description</label>

            <textarea
              id="task-description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Add a short description..."
              rows={4}
              maxLength={300}
            />

            {errors.description && (
              <small className="field-error">
                {errors.description}
              </small>
            )}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="task-priority">Priority</label>

              <select
                id="task-priority"
                name="priority"
                value={formData.priority}
                onChange={handleChange}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="task-status">Status</label>

              <select
                id="task-status"
                name="status"
                value={formData.status}
                onChange={handleChange}
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="task-due-date">
              Due date <span>*</span>
            </label>

            <div className="date-input-wrap">
              <CalendarDays size={17} />

              <input
                id="task-due-date"
                type="date"
                name="dueDate"
                value={formData.dueDate}
                onChange={handleChange}
                aria-invalid={Boolean(errors.dueDate)}
              />
            </div>

            {errors.dueDate && (
              <small className="field-error">{errors.dueDate}</small>
            )}
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={onClose}
            >
              Cancel
            </button>

            <button type="submit" className="primary-button">
              <Plus size={17} />
              Create task
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default TaskForm;
