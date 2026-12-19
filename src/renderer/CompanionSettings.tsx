import { companionSettings, type CompanionSettings } from "../shared/companion";
import type { Controls } from "./Permissions";
import s from "./style.module.css";

export function CompanionPreferences({
  data,
  run,
  busy,
}: Controls & { busy: boolean }) {
  const current = data.companion;
  if (!current) return null;
  const change = (patch: Partial<CompanionSettings>) =>
    run(window.relay.saveCompanion({ ...current, ...patch }));
  const off = current.mode === "off";
  return (
    <>
      <h2>Desktop companion</h2>
      <p>
        Ember appears while Relay is minimized. Clicks pass through to your
        desktop. Review requests in Relay.
      </p>
      {!data.companionAvailable && (
        <p role="status">
          Ember is unavailable in this session. Preferences are saved for Ubuntu
          Xorg with compositing.
        </p>
      )}
      <div className={s.row}>
        <label>
          Companion mode
          <select
            disabled={busy}
            value={current.mode}
            onChange={(e) =>
              change({
                mode: companionSettings.shape.mode.parse(e.target.value),
              })
            }
          >
            <option value="perch">Perch</option>
            <option value="roam">Roam</option>
            <option value="off">Off</option>
          </select>
        </label>
        <label>
          Starting corner
          <select
            disabled={busy || off}
            value={current.corner}
            onChange={(e) =>
              change({
                corner: companionSettings.shape.corner.parse(e.target.value),
              })
            }
          >
            <option value="right">Bottom right</option>
            <option value="left">Bottom left</option>
          </select>
        </label>
      </div>
      {(["updates", "trail", "reduced"] as const).map((key) => (
        <label className={s.toggle} key={key}>
          <input
            type="checkbox"
            checked={current[key]}
            disabled={busy || off}
            onChange={(e) => change({ [key]: e.target.checked })}
          />
          {
            {
              updates: "Status bubbles",
              trail: "Fire trail during flight",
              reduced: "Reduce motion",
            }[key]
          }
        </label>
      ))}
      <small>
        Reduced motion keeps Ember still and hides the trail. Your system
        preference also applies.
      </small>
    </>
  );
}
