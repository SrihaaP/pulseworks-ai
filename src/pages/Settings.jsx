
import { useState } from "react";
import {
  Settings as SettingsIcon,
  Bell,
  ShieldCheck,
  User,
  Save,
} from "lucide-react";
import { z } from "zod";

const defaultSettings = {
  workspaceName: "PulseWorks AI",
  emailNotifications: true,
  taskNotifications: true,
  weeklyReports: false,
  profileName: "Srihaa P",
  theme: "Light",
};

const settingsSchema = z.object({
  workspaceName: z.string(),
  emailNotifications: z.boolean(),
  taskNotifications: z.boolean(),
  weeklyReports: z.boolean(),
  profileName: z.string(),
  theme: z.enum(["Light", "Dark"]),
});

function loadStoredSettings() {
  try {
    const storedSettings = window.localStorage.getItem("pulseworks-settings");

    if (!storedSettings) {
      return { settings: defaultSettings, error: "" };
    }

    const result = settingsSchema.safeParse(JSON.parse(storedSettings));

    if (!result.success) {
      throw new Error("Saved workspace settings have an invalid format.");
    }

    return {
      settings: { ...defaultSettings, ...result.data },
      error: "",
    };
  } catch (loadError) {
    console.error("Unable to load saved workspace settings.", loadError);
    return {
      settings: defaultSettings,
      error: "Saved settings could not be loaded. Review them and save again.",
    };
  }
}

function Settings() {
  const [storedPreferences] = useState(loadStoredSettings);
  const [settings, setSettings] = useState(storedPreferences.settings);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(storedPreferences.error);

  const updateSetting = (key, value) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));
    setSaved(false);
    setError("");
  };

  const handleSave = () => {
    try {
      window.localStorage.setItem(
        "pulseworks-settings",
        JSON.stringify(settings)
      );
      setSaved(true);
      setError("");
    } catch (saveError) {
      console.error("Unable to save workspace settings.", saveError);
      setSaved(false);
      setError("Settings could not be saved. Check browser storage access.");
    }
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>Workspace Settings</h1>
          <p>Manage your workspace preferences and notifications.</p>
        </div>
      </div>

      <section className="settings-card">
        <div className="settings-card-heading">
          <SettingsIcon size={20} />
          <div>
            <h2>General Settings</h2>
            <p>Customize your workspace information.</p>
          </div>
        </div>

        <div className="settings-field">
          <label htmlFor="workspaceName">Workspace Name</label>
          <input
            id="workspaceName"
            value={settings.workspaceName}
            onChange={(event) =>
              updateSetting("workspaceName", event.target.value)
            }
          />
        </div>

        <div className="settings-field">
          <label htmlFor="theme">Appearance</label>
          <select
            id="theme"
            value={settings.theme}
            onChange={(event) =>
              updateSetting("theme", event.target.value)
            }
          >
            <option value="Light">Light</option>
            <option value="Dark">Dark</option>
          </select>
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card-heading">
          <Bell size={20} />
          <div>
            <h2>Notifications</h2>
            <p>Choose which workspace updates you receive.</p>
          </div>
        </div>

        {[
          {
            key: "emailNotifications",
            label: "Email Notifications",
            description: "Receive important updates through email.",
          },
          {
            key: "taskNotifications",
            label: "Task Notifications",
            description: "Get notified about task status changes.",
          },
          {
            key: "weeklyReports",
            label: "Weekly Reports",
            description: "Receive a weekly workspace summary.",
          },
        ].map((item) => (
          <label className="settings-toggle" key={item.key}>
            <div>
              <strong>{item.label}</strong>
              <p>{item.description}</p>
            </div>

            <input
              type="checkbox"
              checked={settings[item.key]}
              onChange={(event) =>
                updateSetting(item.key, event.target.checked)
              }
            />
          </label>
        ))}
      </section>

      <section className="settings-card">
        <div className="settings-card-heading">
          <User size={20} />
          <div>
            <h2>Profile Information</h2>
            <p>Update your workspace display name.</p>
          </div>
        </div>

        <div className="settings-field">
          <label htmlFor="profileName">Display Name</label>
          <input
            id="profileName"
            value={settings.profileName}
            onChange={(event) =>
              updateSetting("profileName", event.target.value)
            }
          />
        </div>
      </section>

      <div className="settings-footer">
        {error && <span className="field-error" role="alert">{error}</span>}
        {saved && !error && (
          <span className="settings-saved">
            <ShieldCheck size={16} />
            Settings saved successfully
          </span>
        )}

        <button className="primary-button" onClick={handleSave}>
          <Save size={16} />
          Save Changes
        </button>
      </div>
    </div>
  );
}

export default Settings;
