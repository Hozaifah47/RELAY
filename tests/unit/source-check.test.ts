import { expect, it } from "vitest";
import { checkBehavior } from "../../src/core/source-check";
import { sourceCheck } from "../../src/shared/source-check";

const signal = new AbortController().signal;
const check = { name: "step", cases: [{ args: [2], expected: 3 }] };

it("checks the exported function in a fresh runtime for each fixed case", async () => {
  expect(
    await checkBehavior(
      "let n = 0; export function step(x) { return x + ++n; }",
      {
        name: "step",
        cases: [
          { args: [2], expected: 3 },
          { args: [-1], expected: 0 },
          { args: [2], expected: "3" },
        ],
      },
      signal,
    ),
  ).toEqual(["passed", "passed", "mismatch"]);
});

it("preserves literal arguments and scalar types without interpolating code", async () => {
  const literal = '"); throw Error("unexpected';
  expect(
    await checkBehavior(
      "export default x => x",
      {
        name: "default",
        cases: [literal, null, false, true, "✦"].map((x) => ({
          args: [x],
          expected: x,
        })),
      },
      signal,
    ),
  ).toEqual(Array(5).fill("passed"));
});

it.each([
  ["export const other = x => x", "missing export"],
  ["export function step(){while(true){}}", "time limit"],
  ["while(true){}; export const step = () => 3", "time limit"],
  ["export const step = () => 'x'.repeat(32*1024*1024).length", "error"],
  ["export const step = () => step()", "error"],
  ["import fs from 'node:fs'; export const step = () => 3", "error"],
  ["export const step = () => process.cwd()", "error"],
  ["export const step = () => fetch('http://localhost')", "error"],
  ["export const step = async () => 3", "mismatch"],
  ["export const step = () => ({ valueOf(){return 3} })", "mismatch"],
  ["export const step = () => {throw 'private marker'}", "error"],
  ["await 1; export const step = () => 3", "error"],
])("bounds and isolates %s", async (code, result) => {
  expect(await checkBehavior(code, check, signal)).toEqual([result]);
});

it("stops an active check and refuses a cancelled start", async () => {
  const controller = new AbortController();
  const start = () => checkBehavior("while(true){}", check, controller.signal);
  const running = start();
  controller.abort();
  await expect(running).rejects.toThrow();
  await expect(start()).rejects.toThrow();
});

it("rejects extra options, unsafe names and unbounded test data", () => {
  for (const input of [
    { ...check, command: "anything" },
    { ...check, name: "step()" },
    { ...check, cases: [] },
    { ...check, cases: Array(7).fill(check.cases[0]) },
    ...[
      Infinity,
      NaN,
      1e20,
      "\0",
      "\u202e",
      "token=123",
      {},
      ["value"],
      "x".repeat(129),
    ].map((expected) => ({ ...check, cases: [{ args: [], expected }] })),
  ])
    expect(sourceCheck.safeParse(input).success).toBe(false);
});
