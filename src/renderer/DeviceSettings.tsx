import { useState } from "react";
import type { Controls } from "./Permissions";
import { localSettings } from "../shared/devices";

export function DeviceSettings({ data, run }: Controls) {
  const [message, setMessage] = useState("");
  if (!data.device) return null;
  const { device, sample } = data.device;
  const { policy } = device;
  return (
    <details>
      <summary>Device and idle work</summary>
      <p>
        {device.name} · {sample.os} {sample.arch} · {sample.cores} CPUs ·{" "}
        {sample.freeMB} MB available of {sample.totalMB} MB
      </p>
      <p>
        {data.device.active} reserved slots ·{" "}
        {sample.tools.join(", ") || "No installed CLI detected"} ·{" "}
        {sample.providers.length} ready providers
      </p>
      <form
        key={JSON.stringify(device)}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const settings = localSettings.safeParse({
            name: f.get("name"),
            state: f.get("state"),
            policy: {
              ...policy,
              reserveMB: Number(f.get("reserve")),
              idleSharing: f.has("idle"),
              requireAC: f.has("power"),
              idleMinutes: Number(f.get("minutes")),
              nightChecks: f.has("night"),
            },
          });
          if (settings.success) {
            setMessage("");
            void run(window.relay.configureDevice(settings.data)).then((ok) =>
              setMessage(
                ok
                  ? "Device settings saved."
                  : "Device settings could not be saved.",
              ),
            );
          } else
            setMessage("Use a short device name without private information.");
        }}
      >
        <label>
          Device name{" "}
          <input
            name="name"
            required
            maxLength={64}
            defaultValue={device.name}
          />
        </label>
        <label>
          Team assignments{" "}
          <select name="state" defaultValue={device.state}>
            <option value="enabled">Enabled</option>
            <option value="draining">Drain current work</option>
            <option value="maintenance">Maintenance</option>
            <option value="disabled">Disabled</option>
          </select>
        </label>
        <label>
          Memory reserve (MB){" "}
          <input
            name="reserve"
            type="number"
            min="256"
            max="65536"
            required
            defaultValue={policy.reserveMB}
          />
        </label>
        <p>
          New team calls and scheduled memory checks wait while paused. Active
          calls can finish.
        </p>
        <label>
          <input
            name="idle"
            type="checkbox"
            defaultChecked={policy.idleSharing}
          />
          Wait for idle time before scheduled memory checks
        </label>
        <label>
          Idle minutes{" "}
          <input
            name="minutes"
            required
            type="number"
            min="1"
            max="1440"
            defaultValue={policy.idleMinutes}
          />
        </label>
        <label>
          <input
            name="power"
            type="checkbox"
            defaultChecked={policy.requireAC}
          />
          Require AC power for idle checks
        </label>
        <label>
          <input
            name="night"
            type="checkbox"
            defaultChecked={policy.nightChecks}
          />
          Limit idle checks to 22:00–06:00 local time
        </label>
        <p>
          Idle checks use system inactivity time. Reminders keep their schedule.
          No remote access is granted.
        </p>
        <button type="submit">Save device settings</button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
