import { useState, useEffect, useRef } from "react";
import { FileText, Globe, Settings2, X } from "lucide-react";
import type { Controls } from "./Permissions";
import {
  scripts,
  scriptName,
  webPage,
  type Report,
  type ScriptName,
} from "../shared/tools";
import s from "./style.module.css";
import t from "./tools.module.css";
const api = window.relay;
const when = (stamp: number) => new Date(stamp).toLocaleString();

function Citation({
  report: r,
  run,
  busy,
}: Pick<Controls, "run"> & { report: Report; busy: boolean }) {
  return (
    <>
      <div className={s.row}>
        <h2 className={s.fill}>{r.title || "Page snapshot"}</h2>
        <button
          disabled={busy}
          onClick={() =>
            run(api.browserControl({ revision: r.revision, manual: !r.manual }))
          }
        >
          {r.manual ? "Return control" : "Take over"}
        </button>
      </div>
      <small>
        [1] {r.url} · {when(r.stamp)} · {r.engine}
      </small>
      <small>One GET · SHA-256 {r.sourceHash}</small>
      {r.manual && (
        <p role="status">
          Manual review · Browser reads paused. You can select text and prepare
          a private draft. Returning control discards the draft.
        </p>
      )}
      <pre>
        {r.text || "No readable page text."}
        {r.truncated ? "\n[First 8,000 characters]" : ""}
      </pre>
      {r.form && (
        <>
          <strong>
            {r.forms === 1 ? "Form review" : "First of " + r.forms + " forms"}
          </strong>
          <small>
            {r.form.method} · {r.form.target} · {r.form.fields}{" "}
            {r.form.fields === 1 ? "field" : "fields"} · {r.form.uploads}{" "}
            {r.form.uploads === 1 ? "upload field" : "upload fields"}
          </small>
          <p>
            Submissions and uploads are blocked. No form values were collected.
          </p>
          {!r.manual && !r.rejected && (
            <button
              disabled={busy}
              className={s.danger}
              onClick={() => run(api.denyForm({ revision: r.revision }))}
            >
              Reject submission
            </button>
          )}
        </>
      )}
      {r.manual ? (
        <label>
          Private draft · stays in this view
          <textarea
            autoComplete="off"
            spellCheck={false}
            maxLength={4000}
            placeholder="Leave credentials out of this draft."
          />
        </label>
      ) : (
        r.links.length > 0 && (
          <>
            <h3>Links on this origin</h3>
            {r.links.map((href) => (
              <button
                className={s.line}
                key={href}
                disabled={busy}
                onClick={() => run(api.research({ url: href }))}
              >
                Review {href}
              </button>
            ))}
          </>
        )
      )}
    </>
  );
}

export function Tools({
  data,
  run,
  busy,
  settings,
  routines,
}: Controls & { busy: boolean; settings: () => void; routines: () => void }) {
  const [a, left] = useState(""),
    [b, right] = useState("");
  const [url, edit] = useState(data.tool?.report?.url ?? "");
  const [script, setScript] = useState<ScriptName>("totals");
  const [failedImage, failed] = useState("");
  const { tool, project } = data,
    file = tool?.file,
    report = tool?.report;
  const first = data.sources.find((n) => n.id === a),
    second = data.sources.find((n) => n.id === b);
  const observe = data.permissions?.mode === "Observe";
  const address = webPage.safeParse(url.trim());
  const result = useRef<HTMLElement>(null);
  useEffect(() => {
    if (tool) {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: "nearest" });
    }
  }, [
    tool?.stamp,
    file?.stamp,
    report?.revision,
    report?.manual,
    report?.rejected,
  ]);
  return (
    <>
      <div className={s.row}>
        <h1 className={t.title}>Tools</h1>
        <button onClick={routines}>
          Routines
          {data.workflows?.inbox.length
            ? " · " + data.workflows.inbox.length + " new"
            : ""}
        </button>
        <button onClick={settings}>
          <Settings2 />
          Permissions and settings
        </button>
      </div>
      {busy && <p role="status">Working… Use Stop to cancel.</p>}
      {tool && (
        <section
          tabIndex={-1}
          ref={result}
          aria-label="Tool result"
          className={t.result}
        >
          <div className={s.row}>
            <strong className={s.fill}>
              {file
                ? "Selected file"
                : report
                  ? "Cited snapshot"
                  : tool.comparison
                    ? "Note comparison"
                    : "Application"}
            </strong>
            <button onClick={() => run(api.clearTool({}))}>
              <X />
              Clear result
            </button>
          </div>
          {tool.message && <p role="status">{tool.message}</p>}
          {tool.stamp && <small>{when(tool.stamp)}</small>}
          {report && <Citation report={report} run={run} busy={busy} />}
          {tool.sources?.map((source, i) => (
            <small key={i}>
              {i ? "＋" : "−"} {source.path} · {source.revision}
            </small>
          ))}
          {tool.comparison && (
            <pre>
              {tool.comparison.join("\n") || "No differences in indexed text."}
            </pre>
          )}
          {file && (
            <>
              <h2>{file.name}</h2>
              <small>
                {file.bytes.toLocaleString()} bytes · {when(file.stamp)} ·
                SHA-256 {file.revision}
              </small>
              {file.png ? (
                failedImage === file.revision ? (
                  <p role="alert">Screenshot could not be decoded.</p>
                ) : (
                  <img
                    className={t.shot}
                    alt={"Selected screenshot " + file.name}
                    width={file.width}
                    height={file.height}
                    onError={() => failed(file.revision)}
                    src={"data:image/png;base64," + file.png}
                  />
                )
              ) : (
                <>
                  <pre>
                    {file.text || "Empty document."}
                    {file.truncated ? "\n[First 8,000 characters]" : ""}
                  </pre>
                  <div className={s.row}>
                    <label>
                      Read-only script
                      <select
                        value={script}
                        onChange={(e) =>
                          setScript(scriptName.parse(e.target.value))
                        }
                      >
                        <option value="totals">Count lines and words</option>
                        <option value="blanks">Count blank lines</option>
                      </select>
                    </label>
                    <button
                      disabled={busy || observe}
                      onClick={() =>
                        run(api.runScript({ script, revision: file.revision }))
                      }
                    >
                      Review script
                    </button>
                  </div>
                  <small>
                    /usr/bin/mawk · Full document on standard input ·{" "}
                    {scripts[script]}
                  </small>
                </>
              )}
            </>
          )}
        </section>
      )}
      {!report?.manual && (
        <>
          <h2 className={s.caption}>Documents and screenshots</h2>
          <div className={s.row}>
            <button
              disabled={busy}
              className={s.primary}
              onClick={() => run(api.selectFile({}))}
            >
              <FileText />
              Choose file
            </button>
            <small>TXT, Markdown or CSV up to 1 MiB · PNG up to 2 MiB</small>
          </div>
          <h2 className={s.caption}>Read a page</h2>
          <form
            className={s.row}
            onSubmit={(e) => {
              e.preventDefault();
              if (address.success && !busy)
                void run(api.research({ url: address.data }));
            }}
          >
            <label className={s.fill}>
              Page address
              <input
                type="url"
                maxLength={1024}
                value={url}
                onChange={(e) => edit(e.target.value)}
                placeholder="https://example.org/"
              />
            </label>
            <button disabled={busy || !address.success}>
              <Globe />
              Review page
            </button>
          </form>
          <small>
            Public HTTPS or a trusted http://127.0.0.1:port/ test server.
            Include the final slash for a site root. Omit queries and fragments.
          </small>
          <h2 className={s.caption}>Local comparison · MCP</h2>
          {data.sources.length >= 2 && project ? (
            <div className={s.row}>
              {[a, b].map((value, i) => (
                <label className={t.note} key={i}>
                  {i ? "Right note" : "Left note"}
                  <select
                    value={value}
                    onChange={(e) => (i ? right : left)(e.target.value)}
                  >
                    <option value="">Select note</option>
                    {data.sources.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.path}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <button
                disabled={busy || !first || !second || a === b}
                onClick={() =>
                  run(
                    api.compare({
                      project,
                      a,
                      b,
                      left: first!.revision,
                      right: second!.revision,
                    }),
                  )
                }
              >
                Compare
              </button>
            </div>
          ) : (
            <p>
              Choose a folder with at least two notes to compare indexed text.
            </p>
          )}
          <h2 className={s.caption}>GNOME Calculator</h2>
          <div className={s.row}>
            <button
              disabled={busy || observe}
              onClick={() =>
                run(
                  data.calculatorAllowed
                    ? api.launchCalculator({})
                    : api.grantCalculator({}),
                )
              }
            >
              {data.calculatorAllowed
                ? "Launch calculator"
                : "Review launch permission"}
            </button>
            {data.calculatorAllowed && (
              <button onClick={() => run(api.revokeCalculator({}))}>
                Revoke calculator access
              </button>
            )}
          </div>
          {observe && (
            <small>Observe mode blocks scripts and app launches.</small>
          )}
        </>
      )}
      {Boolean(data.toolHistory?.length) && (
        <details>
          <summary>Recent tool checks</summary>
          {data.toolHistory?.map((row, i) => (
            <small key={i}>
              {when(row.stamp)} · {row.tool} · {row.state} ·{" "}
              {row.revision.slice(0, 12)}
            </small>
          ))}
        </details>
      )}
    </>
  );
}
