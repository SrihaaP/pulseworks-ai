
import { useState } from "react";
import { ShieldCheck, X, Activity } from "lucide-react";

function SystemBanner() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const appName = import.meta.env.VITE_APP_NAME || "PulseWorks AI";
  const environment = import.meta.env.VITE_APP_ENV || "development";

  const environmentLabel =
    environment.charAt(0).toUpperCase() + environment.slice(1);

  const isProduction = environment.toLowerCase() === "production";

  return (
    <div className="system-banner">
      <div className="system-banner-left">
        <span className="system-status-icon">
          <ShieldCheck size={17} />
        </span>

        <div>
          <strong>{appName} workspace ready</strong>
          <span>
            Your workspace is active and ready to use.
          </span>
        </div>
      </div>

      <div className="system-banner-right">
        <span className="system-live">
          <Activity size={14} />
          {environmentLabel} environment
        </span>

        <button
          type="button"
          className="banner-close"
          onClick={() => setVisible(false)}
          aria-label="Dismiss banner"
        >
          <X size={17} />
        </button>
      </div>

      <span className="sr-only">
        {isProduction ? "Production mode" : "Development mode"}
      </span>
    </div>
  );
}

export default SystemBanner;
