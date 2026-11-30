
import { useState } from "react";
import {
  CloudDownload,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ListTodo,
} from "lucide-react";
import { fetchExternalTasks } from "../services/externalApi";

function ExternalTasks({ onImportTasks }) {
  const [externalTasks, setExternalTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [imported, setImported] = useState(false);
  const [importCount, setImportCount] = useState(0);

  const loadTasks = async () => {
    setLoading(true);
    setError("");
    setImported(false);

    try {
      const data = await fetchExternalTasks();

      if (!Array.isArray(data)) {
        throw new Error("Invalid API response received.");
      }

      setExternalTasks(data);
      setLoaded(true);
    } catch (err) {
      setError(
        err.message || "Unable to fetch external tasks. Please try again."
      );
      setLoaded(false);
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    if (externalTasks.length === 0) return;

    setImportCount(onImportTasks(externalTasks));
    setImported(true);
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>External API Integration</h1>
          <p>
            Fetch, validate and import task records from an external API.
          </p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={loadTasks}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? "Fetching..." : "Fetch API Data"}
        </button>
      </div>

      <div className="task-summary-grid">
        <div className="task-summary-card">
          <CloudDownload size={21} />
          <span>Fetched Records</span>
          <strong>{externalTasks.length}</strong>
        </div>

        <div className="task-summary-card">
          <CheckCircle2 size={21} />
          <span>Completed Records</span>
          <strong>
            {externalTasks.filter(
              (task) => task.status === "Completed"
            ).length}
          </strong>
        </div>

        <div className="task-summary-card">
          <ListTodo size={21} />
          <span>Pending Records</span>
          <strong>
            {externalTasks.filter(
              (task) => task.status === "Pending"
            ).length}
          </strong>
        </div>

        <div className="task-summary-card">
          <CheckCircle2 size={21} />
          <span>Import Status</span>
          <strong className="api-status-value">
            {imported
              ? importCount > 0
                ? "Done"
                : "Already Added"
              : "Ready"}
          </strong>
        </div>
      </div>

      {error && (
        <div className="api-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {!loaded && !loading && !error && (
        <div className="empty-state">
          <CloudDownload size={34} />
          <h3>Connect to External Data</h3>
          <p>
            Fetch sample task records from JSONPlaceholder using the
            Fetch API Data button.
          </p>
        </div>
      )}

      {loading && (
        <div className="empty-state">
          <RefreshCw size={25} />
          <h3>Fetching external data...</h3>
          <p>Please wait while the API responds.</p>
        </div>
      )}

      {loaded && (
        <>
          <div className="api-results-heading">
            <div>
              <h2>Fetched Tasks</h2>
              <p>Validated records received from the external service.</p>
            </div>
            <span>{externalTasks.length} records</span>
          </div>

          <div className="external-task-list">
            {externalTasks.map((task) => (
              <div className="external-task-card" key={task.id}>
                <div className="external-task-details">
                  <strong>{task.title}</strong>
                  <p>{task.description}</p>
                </div>

                <div className="external-task-meta">
                  <span
                    className={`external-status ${
                      task.status === "Completed"
                        ? "external-status-completed"
                        : "external-status-pending"
                    }`}
                  >
                    {task.status}
                  </span>
                  <span className="external-source">External API</span>
                </div>
              </div>
            ))}
          </div>

          <div className="api-import-section">
            <div>
              <strong>Import external records</strong>
              <p>
                Add fetched tasks to your PulseWorks AI workspace.
              </p>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={handleImport}
              disabled={externalTasks.length === 0 || imported}
            >
              <CloudDownload size={16} />
              {imported
                ? importCount > 0
                  ? `Imported ${importCount} Tasks`
                  : "Already Imported"
                : "Import Tasks"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default ExternalTasks;
