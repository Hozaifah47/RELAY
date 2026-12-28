import { z } from "zod";
import { containsSecret } from "./privacy";

const scalar = z.union([
  z
    .number()
    .refine(
      (n) =>
        !Object.is(n, -0) && (!Number.isInteger(n) || Number.isSafeInteger(n)),
    ),
  z.boolean(),
  z.null(),
  z
    .string()
    .max(128)
    .refine(
      (s) =>
        !/[\x00-\x1f\x7f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff\ufeff]/u.test(
          s,
        ) && !containsSecret(s),
    ),
]);

const exportName = z.string().regex(/^[a-zA-Z_$][\w$]{0,63}$/);

export const sourceCheck = z.strictObject({
  name: exportName,
  cases: z
    .array(
      z.strictObject({
        name: exportName.optional(),
        args: z.array(scalar).max(6),
        expected: scalar,
      }),
    )
    .min(1)
    .max(6),
});
export type SourceCheck = z.infer<typeof sourceCheck>;

export const outcomes = z
  .array(
    z.enum([
      "passed",
      "mismatch",
      "missing export",
      "error",
      "time limit",
      "unavailable",
    ]),
  )
  .min(1)
  .max(6);
export type Outcomes = z.infer<typeof outcomes>;

export function checkLines(check: SourceCheck, results?: Outcomes) {
  return check.cases
    .map(
      ({ name = check.name, args, expected }, index) =>
        (results ? results[index] + " · " : "") +
        name +
        "(" +
        args.map((arg) => JSON.stringify(arg)).join(", ") +
        ") expects " +
        JSON.stringify(expected),
    )
    .join("\n");
}
