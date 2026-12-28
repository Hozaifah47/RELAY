import { expect, it } from "vitest";
import { checkSyntax } from "../../src/core/source-edit";
import { reviewExports } from "../../src/core/export-review";

const goal = "Export function advance(x) and function rewind(x).";
async function inspect(source: string, request = goal, path = "clock.js") {
  return reviewExports(request, await checkSyntax(path, source));
}

it("compares the public names, ignoring comments, strings and unexported functions", async () => {
  expect(
    await inspect(
      "export const advance = x=>x+1; function rewind(){}; // export { rewind }",
    ),
  ).toEqual({ present: ["advance"], absent: ["rewind"] });
  expect(
    await inspect(
      'const code="export function rewind(){}"; export {code as advance}',
    ),
  ).toEqual({ present: ["advance"], absent: ["rewind"] });
  expect(await inspect("export default function advance() {}")).toEqual({
    present: ["default"],
    absent: ["advance", "rewind"],
  });
  expect(await inspect("export const advance = 1, rewind=2;")).toBeUndefined();
  expect(
    await inspect('export {forward as advance, back as rewind} from "./other"'),
  ).toBeUndefined();
  expect(
    await inspect(
      'export type { rewind } from "./clock"; export class advance {}',
      goal,
      "clock.ts",
    ),
  ).toEqual({ present: ["advance"], absent: ["rewind"] });
});
it("skips uncertain or oversized inventories and goals without explicit export references", async () => {
  for (const source of [
    'export * from "./other";',
    "export const {advance}=clock;",
    "module.exports = {};",
    Array.from({ length: 33 }, (_, i) => "export const value" + i + "=0;").join(
      "\n",
    ),
  ])
    expect(await inspect(source)).toBeUndefined();
  expect(
    await inspect("export const advance=1;", "Call the function rewind(x)"),
  ).toBeUndefined();
  expect(
    await inspect("export const advance=1;", "Fix the export"),
  ).toBeUndefined();
  expect(await inspect("{}", goal, "clock.json")).toBeUndefined();
});
