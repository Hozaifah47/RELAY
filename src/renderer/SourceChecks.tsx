import { sourceCheck } from "../shared/source-check";
import s from "./style.module.css";

export type CheckForm = {
  name: string;
  rows: { args: string; expected: string }[];
};

export function parseCheck(form: CheckForm) {
  try {
    return sourceCheck.safeParse({
      name: form.name,
      cases: form.rows.map((r) => ({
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
        onClick={() => update({ name: "", rows: [{ args: "", expected: "" }] })}
      >
        Add function check
      </button>
    );
  const { rows, name } = form;
  function change(index: number, field: "args" | "expected", value: string) {
    update({
      name,
      rows: rows.map((row, i) =>
        i === index ? { ...row, [field]: value } : row,
      ),
    });
  }
  return (
    <>
      <h3>Local function check</h3>
      <p>
        Choose a .js or .mjs module with a synchronous export and no imports.
        QuickJS runs the draft in isolation after your send approval. Cases stay
        local. Every case must pass before you can apply the edit.
      </p>
      <label>
        Export name
        <input
          maxLength={64}
          value={form.name}
          onChange={(e) => update({ ...form, name: e.target.value })}
        />
      </label>
      <small>
        Enter up to six arguments as a JSON array. Use numbers, quoted strings,
        true, false or null for each argument and result.
      </small>
      {rows.map((r, i) => (
        <div className={s.row} key={i}>
          <label className={s.fill}>
            Arguments {i + 1}
            <input
              maxLength={1024}
              value={r.args}
              onChange={(e) => change(i, "args", e.target.value)}
            />
          </label>
          <label className={s.fill}>
            Expected result {i + 1}
            <input
              maxLength={256}
              value={r.expected}
              onChange={(e) => change(i, "expected", e.target.value)}
            />
          </label>
        </div>
      ))}
      {form.name &&
        rows.every((r) => r.args && r.expected) &&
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
            update({ ...form, rows: [...rows, { args: "", expected: "" }] })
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
