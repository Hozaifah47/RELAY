import { expect, it } from "vitest";
import { footprintBytes } from "../e2e/renderer-memory";

function totals(value: unknown) {
  return {
    pid: 37,
    args: { dumps: { process_totals: { private_footprint_bytes: value } } },
  };
}

it("decodes the requested renderer's hexadecimal private footprint", () => {
  expect(footprintBytes(totals("ff000"), 37)).toBe(1020 * 1024);
  expect(footprintBytes(totals("ff000"), 38)).toBeUndefined();
});

it("ignores incomplete traces, RSS-only totals and invalid sizes", () => {
  expect(footprintBytes(null, 37)).toBeUndefined();
  expect(
    footprintBytes(
      {
        pid: 37,
        args: { dumps: { process_totals: { resident_set_bytes: "200" } } },
      },
      37,
    ),
  ).toBeUndefined();
  for (const value of [undefined, 42, "", "0", "-10", "1g", "ffffffffffffffff"])
    expect(footprintBytes(totals(value), 37)).toBeUndefined();
});
