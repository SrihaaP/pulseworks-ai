
import {
  BarChart3,
  CheckCircle2,
  Clock,
  ListTodo,
  TrendingUp,
} from "lucide-react";

function Analytics({ tasks = [] }) {
  const total = tasks.length;

  const completed = tasks.filter(
    (task) => task.status === "Completed"
  ).length;

  const inProgress = tasks.filter(
    (task) => task.status === "In Progress"
  ).length;

  const pending = tasks.filter(
    (task) => task.status === "Pending"
  ).length;

  const completionRate =
    total > 0 ? Math.round((completed / total) * 100) : 0;

  const stats = [
    {
      label: "Total Tasks",
      value: total,
      icon: ListTodo,
    },
    {
      label: "Completed",
      value: completed,
      icon: CheckCircle2,
    },
    {
      label: "In Progress",
      value: inProgress,
      icon: TrendingUp,
    },
    {
      label: "Pending",
      value: pending,
      icon: Clock,
    },
  ];

  const statusData = [
    { label: "Completed", value: completed },
    { label: "In Progress", value: inProgress },
    { label: "Pending", value: pending },
  ];

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>Workspace Analytics</h1>
          <p>Track task progress and understand your team's productivity.</p>
        </div>
      </div>

      <div className="task-summary-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="task-summary-card" key={stat.label}>
              <Icon size={21} />
              <span>{stat.label}</span>
              <strong>{stat.value}</strong>
            </div>
          );
        })}
      </div>

      <div className="analytics-grid">
        <section className="analytics-card">
          <div className="analytics-card-heading">
            <div>
              <h2>Task Completion</h2>
              <p>Overall workspace completion rate</p>
            </div>
            <BarChart3 size={21} />
          </div>

          <div className="completion-content">
            <div className="completion-circle">
              <strong>{completionRate}%</strong>
              <span>Completed</span>
            </div>

            <div className="completion-details">
              <p>
                <strong>{completed}</strong> of{" "}
                <strong>{total}</strong> tasks completed
              </p>
              <div className="completion-track">
                <div
                  className="completion-fill"
                  style={{ width: `${completionRate}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="analytics-card">
          <div className="analytics-card-heading">
            <div>
              <h2>Task Distribution</h2>
              <p>Current status breakdown</p>
            </div>
            <TrendingUp size={21} />
          </div>

          <div className="distribution-list">
            {statusData.map((item) => {
              const percentage =
                total > 0 ? (item.value / total) * 100 : 0;

              return (
                <div className="distribution-item" key={item.label}>
                  <div className="distribution-label">
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>

                  <div className="distribution-track">
                    <div
                      className={`distribution-fill ${item.label
                        .toLowerCase()
                        .replace(" ", "-")}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="analytics-note">
        <TrendingUp size={19} />
        <div>
          <strong>Workspace performance</strong>
          <p>
            Your workspace currently has {completionRate}% task completion.
            Keep updating task statuses to maintain accurate analytics.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Analytics;
