import { useEffect, useState } from "react";
import { Activity as ActivityIcon, RefreshCw } from "lucide-react";
import { fetchActivities } from "../services/externalApi";
import { socket } from "../services/socketClient";

const MAX_ACTIVITIES = 50;

function mergeActivities(current, incoming) {
  const activitiesById = new Map(
    current.map((activity) => [activity.id, activity])
  );

  for (const activity of incoming) {
    if (activity?.id) {
      activitiesById.set(activity.id, {
        ...activitiesById.get(activity.id),
        ...activity,
      });
    }
  }

  return [...activitiesById.values()]
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, MAX_ACTIVITIES);
}

function formatActivityTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  return date.toLocaleString();
}

function ActivityFeed({ currentUser }) {
  const [activities, setActivities] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isActive = true;

    const handleActivity = (activity) => {
      if (!activity?.id) return;
      setActivities((current) => mergeActivities(current, [activity]));
    };

    socket.on("activity", handleActivity);

    fetchActivities()
      .then((recentActivities) => {
        if (!Array.isArray(recentActivities)) {
          throw new Error("The activity response was invalid.");
        }

        if (isActive) {
          setActivities((current) =>
            mergeActivities(current, recentActivities)
          );
        }
      })
      .catch((fetchError) => {
        if (isActive) {
          setError(fetchError.message || "Unable to load workspace activity.");
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
      socket.off("activity", handleActivity);
    };
  }, [reloadKey]);

  const retryLoading = () => {
    setIsLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  };

  return (
    <section className="tasks-section activity-feed" aria-labelledby="activity-feed-title">
      <div className="tasks-section-heading">
        <div>
          <h2 id="activity-feed-title">Live Workspace Activity</h2>
          <p>Recent actions from your workspace.</p>
        </div>
        <ActivityIcon size={18} aria-hidden="true" />
      </div>

      {isLoading && activities.length === 0 && (
        <div className="activity-feed-state" role="status">
          Loading recent activity...
        </div>
      )}

      {error && (
        <div className="activity-feed-error" role="alert">
          <span>
            {activities.length > 0
              ? "Could not refresh recent activity."
              : error}
          </span>
          <button
            type="button"
            className="activity-feed-retry"
            onClick={retryLoading}
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && activities.length === 0 && (
        <div className="empty-state activity-feed-empty">
          <h3>No activity yet</h3>
          <p>Workspace task updates will appear here.</p>
        </div>
      )}

      {activities.length > 0 && (
        <ul className="activity-feed-list" aria-live="polite">
          {activities.map((activity) => (
            <li className="activity-feed-item" key={activity.id}>
              <span className="activity-feed-marker" aria-hidden="true" />
              <div className="activity-feed-content">
                <p>
                  <strong>
                    {activity.actorName ||
                      (activity.actor === currentUser?.id
                        ? currentUser.displayName
                        : "Workspace member")}
                  </strong>{" "}
                  {activity.description}
                </p>
                <time dateTime={activity.createdAt}>
                  {formatActivityTime(activity.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default ActivityFeed;
