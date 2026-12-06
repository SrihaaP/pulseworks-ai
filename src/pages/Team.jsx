
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Users,
  ShieldCheck,
  X,
  AlertCircle,
} from "lucide-react";
import {
  fetchTeamMembers,
  addTeamMember,
} from "../services/externalApi";

const initialForm = {
  name: "",
  email: "",
  role: "Member",
};

function Team() {
  const [members, setMembers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    async function loadMembers() {
      try {
        setLoading(true);
        const data = await fetchTeamMembers();
        setMembers(data);
        setError("");
      } catch (err) {
        setError(err.message || "Unable to load team members.");
      } finally {
        setLoading(false);
      }
    }

    loadMembers();
  }, []);

  const stats = useMemo(() => ({
    total: members.length,
    admins: members.filter(
      (member) => member.role === "Admin"
    ).length,
    teamMembers: members.filter(
      (member) => member.role === "Member"
    ).length,
  }), [members]);

  const filteredMembers = members.filter((member) => {
    const matchesSearch = `${member.name} ${member.email}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase());

    const matchesRole =
      filterRole === "All" || member.role === filterRole;

    return matchesSearch && matchesRole;
  });

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };

  const handleAddMember = async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    const name = formData.name.trim().replace(/\s+/g, " ");
    const email = formData.email.trim().toLowerCase();

    if (name.length < 2 || name.length > 60) {
      setFormError("Name must contain 2 to 60 characters.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Please enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const newMember = await addTeamMember({
        name,
        email,
        role: formData.role,
      });

      setMembers((previous) => [newMember, ...previous]);
      setFormData(initialForm);
      setShowForm(false);
      setError("");
    } catch (err) {
      setFormError(err.message || "Unable to add team member.");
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
          <h1>Team</h1>
          <p>Manage your workspace team.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => setShowForm(true)}
        >
          <Plus size={17} />
          Add Member
        </button>
      </div>

      <div className="task-summary-grid">
        <div className="task-summary-card">
          <span>Total Members</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="task-summary-card">
          <span>Administrators</span>
          <strong>{stats.admins}</strong>
        </div>

        <div className="task-summary-card">
          <span>Team Members</span>
          <strong>{stats.teamMembers}</strong>
        </div>

        <div className="task-summary-card">
          <span>Workspace</span>
          <strong><Users size={22} /></strong>
        </div>
      </div>

      <div className="tasks-section">
        <div className="tasks-section-heading">
          <div>
            <h2>Workspace Members</h2>
            <p>View and manage your team members.</p>
          </div>
        </div>

        <div className="tasks-toolbar">
          <div className="tasks-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search team members..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <select
            value={filterRole}
            onChange={(event) => setFilterRole(event.target.value)}
          >
            <option value="All">All Roles</option>
            <option value="Admin">Admin</option>
            <option value="Member">Member</option>
          </select>
        </div>

        {error && <p role="alert">{error}</p>}

        <div className="tasks-list">
          {loading ? (
            <div className="empty-state">
              <p>Loading team members...</p>
            </div>
          ) : filteredMembers.length > 0 ? (
            filteredMembers.map((member) => (
              <div className="task-summary-card" key={member.id}>
                <h3>{member.name}</h3>
                <p>{member.email}</p>
                <span>
                  <ShieldCheck size={15} /> {member.role}
                </span>
              </div>
            ))
          ) : (
            <div className="empty-state">
              <Users size={28} />
              <h3>No team members found</h3>
              <p>Add a team member to get started.</p>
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
            aria-labelledby="team-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="section-kicker">WORKSPACE</span>
                <h2 id="team-modal-title">Add a team member</h2>
                <p>Add a member to your workspace team.</p>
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

            <form onSubmit={handleAddMember} noValidate>
              {formError && (
                <div className="form-error-banner" role="alert">
                  <AlertCircle size={18} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="member-name">
                  Member name <span>*</span>
                </label>

                <input
                  id="member-name"
                  name="name"
                  type="text"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter member name"
                  maxLength={60}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="member-email">
                  Email address <span>*</span>
                </label>

                <input
                  id="member-email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="e.g. member@example.com"
                  maxLength={254}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="member-role">Member role</label>

                <select
                  id="member-role"
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                >
                  <option value="Member">Member</option>
                  <option value="Admin">Admin</option>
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
                  {isSubmitting ? "Adding..." : "Add member"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export default Team;
