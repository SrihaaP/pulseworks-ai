
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  FolderKanban,
  X,
  AlertCircle,
} from "lucide-react";
import {
  fetchProjects,
  createProject,
} from "../services/externalApi";

const initialForm = {
  name: "",
  description: "",
  status: "Planning",
};

function Projects() {
  const [projects, setProjects] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    async function loadProjects() {
      try {
        setLoading(true);
        const data = await fetchProjects();
        setProjects(data);
        setError("");
      } catch (err) {
        setError(err.message || "Unable to load projects.");
      } finally {
        setLoading(false);
      }
    }

    loadProjects();
  }, []);

  const stats = useMemo(() => ({
    total: projects.length,
    active: projects.filter(
      (project) => project.status === "In Progress"
    ).length,
    completed: projects.filter(
      (project) => project.status === "Completed"
    ).length,
  }), [projects]);

  const filteredProjects = projects.filter((project) => {
    const matchesSearch = `${project.name} ${project.description}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase());

    const matchesStatus =
      filterStatus === "All" || project.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };

  const handleCreateProject = async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    const name = formData.name.trim().replace(/\s+/g, " ");

    if (name.length < 2 || name.length > 100) {
      setFormError("Project name must contain 2 to 100 characters.");
      return;
    }

    if (formData.description.trim().length > 500) {
      setFormError("Description cannot exceed 500 characters.");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const newProject = await createProject({
        name,
        description: formData.description.trim(),
        status: formData.status,
      });

      setProjects((previous) => [newProject, ...previous]);
      setFormData(initialForm);
      setShowForm(false);
      setError("");
    } catch (err) {
      setFormError(err.message || "Unable to create project.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeForm = () => {
    if (isSubmitting) return;
    setShowForm(false);
    setFormData(initialForm);
    setFormError("");
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Projects</h1>
          <p>Manage your workspace projects.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => setShowForm(true)}
        >
          <Plus size={17} />
          Create Project
        </button>
      </div>

      <div className="task-summary-grid">
        <div className="task-summary-card">
          <span>Total Projects</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="task-summary-card">
          <span>Active Projects</span>
          <strong>{stats.active}</strong>
        </div>

        <div className="task-summary-card">
          <span>Completed Projects</span>
          <strong>{stats.completed}</strong>
        </div>

        <div className="task-summary-card">
          <span>Planning</span>
          <strong>
            {projects.filter(
              (project) => project.status === "Planning"
            ).length}
          </strong>
        </div>
      </div>

      <div className="tasks-section">
        <div className="tasks-section-heading">
          <div>
            <h2>Workspace Projects</h2>
            <p>Track and manage your project activities.</p>
          </div>
        </div>

        <div className="tasks-toolbar">
          <div className="tasks-search">
            <Search size={17} />
            <input
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <select
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
          >
            <option value="All">All Projects</option>
            <option value="Planning">Planning</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
        </div>

        {error && <p role="alert">{error}</p>}

        <div className="tasks-list">
          {loading ? (
            <div className="empty-state">
              <p>Loading projects...</p>
            </div>
          ) : filteredProjects.length > 0 ? (
            filteredProjects.map((project) => (
              <div className="task-summary-card" key={project.id}>
                <h3>{project.name}</h3>
                <p>
                  {project.description || "No description provided."}
                </p>
                <span>{project.status}</span>
              </div>
            ))
          ) : (
            <div className="empty-state">
              <FolderKanban size={28} />
              <h3>No projects found</h3>
              <p>Create a project to get started.</p>
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div className="modal-backdrop" onMouseDown={closeForm}>
          <section
            className="task-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="section-kicker">WORKSPACE</span>
                <h2 id="project-modal-title">Create a new project</h2>
                <p>Add details to organize your workspace project.</p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeForm}
                aria-label="Close form"
                disabled={isSubmitting}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateProject} noValidate>
              {formError && (
                <div className="form-error-banner" role="alert">
                  <AlertCircle size={18} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="project-name">
                  Project name <span>*</span>
                </label>

                <input
                  id="project-name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Website Redesign"
                  maxLength={100}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="project-description">Description</label>

                <textarea
                  id="project-description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Add a short project description..."
                  rows={4}
                  maxLength={500}
                />
              </div>

              <div className="form-group">
                <label htmlFor="project-status">Project status</label>

                <select
                  id="project-status"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                >
                  <option value="Planning">Planning</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={closeForm}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={isSubmitting}
                >
                  <Plus size={17} />
                  {isSubmitting ? "Creating..." : "Create project"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export default Projects;
