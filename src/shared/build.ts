// Vite folds the test flag at build time. Only unbundled unit tests read VITEST.
declare const __RELAY_ACCEPTANCE__: boolean;
export const exercises =
  typeof __RELAY_ACCEPTANCE__ !== "undefined"
    ? __RELAY_ACCEPTANCE__
    : typeof process !== "undefined" && process.env.VITEST === "true";
