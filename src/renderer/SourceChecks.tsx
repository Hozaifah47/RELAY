import { sourceCheck } from "../shared/source-check";
import s from "./style.module.css";

export type CheckForm = {
  rows: { name: string; args: string; expected: string }[];
};

export function parseCheck(form: CheckForm) {
  try {
    return sourceCheck.safeParse({
      name: form.rows[0].name,
      cases: form.rows.map((r) => ({
        ...(r.name !== form.rows[0].name ? { name: r.name } : {}),
        args: JSON.parse(r.args),
        expected: JSON.parse(r.expected),
      })),
    }).data;
  } catch {
    return undefined;
  }
}

export function SourceChecks({
  form,
  update,
}: {
  form?: CheckForm;
  update: (next?: CheckForm) => void;
}) {
  if (!form)
    return (
      <button
        onClick={() => update({ rows: [{ name: "", args: "", expected: "" }] })}
      >
        Add function check
      </button>
    );
  const { rows } = form;
  function change(
    index: number,
    field: "name" | "args" | "expected",
    value: string,
  ) {
    update({
      rows: rows.map((row, i) =>
        i === index ? { ...row, [field]: value } : row,
      ),
    });
  }
  return (
    <>
      <h3>Local function check</h3>
      <p>
        Check up to six cases across synchronous exports in a .js or .mjs file
        without imports. QuickJS runs each case locally in isolation after you
        approve the request. All cases must pass before you can apply the edit.
      </p>
      <small>
        Enter up to six arguments as a JSON array. Use numbers, quoted strings,
        true, false or null for each argument and result.
      </small>
      {rows.map((r, i) => (
        <div className={s.checkCase} key={i}>
          <label>
            {i === 0 ? "Export name" : "Export name " + (i + 1)}
            <input
              maxLength={64}
              value={r.name}
              onChange={(e) => change(i, "name", e.target.value)}
            />
          </label>
          <label>
            Arguments {i + 1}
            <input
              maxLength={1024}
              value={r.args}
              onChange={(e) => change(i, "args", e.target.value)}
            />
          </label>
          <label>
            Expected result {i + 1}
            <input
              maxLength={256}
              value={r.expected}
              onChange={(e) => change(i, "expected", e.target.value)}
            />
          </label>
        </div>
      ))}
      {rows.every((r) => r.name && r.args && r.expected) &&
        !parseCheck(form) && (
          <p role="alert">
            Check the export name and JSON values. Limit strings to 128
            characters and omit sensitive data.
          </p>
        )}
      <div className={s.row}>
        <button
          disabled={rows.length === 6}
          onClick={() =>
            update({
              rows: [
                ...rows,
                { name: rows[rows.length - 1].name, args: "", expected: "" },
              ],
            })
          }
        >
          Add case
        </button>
        <button
          onClick={() =>
            update(
              rows.length === 1
                ? undefined
                : { ...form, rows: rows.slice(0, -1) },
            )
          }
        >
          {rows.length === 1 ? "Remove check" : "Remove last case"}
        </button>
      </div>
    </>
  );
}
