import { it, expect } from "vitest";
import { permissionRequest, monitorRequest } from "../../src/shared/requests";
import { personalReasoning } from "../../src/shared/reasoning";
import type { Candidate } from "../../src/shared/delegation";
it("requires a direct command, and never expands rights from text", () => {
  expect(
    permissionRequest("Please block browsing in this project."),
  ).toMatchObject({ action: "block", tool: "research" });
  expect(permissionRequest("revoke all permissions")).toMatchObject({
    action: "withdraw",
  });
  expect(permissionRequest("how do I revoke all permissions?")).toBeUndefined();
  expect(permissionRequest('Quoted: "block scripts"')).toBeUndefined();
  expect(
    permissionRequest("Allow edits in this project for the next hour."),
  ).toMatchObject({ action: "review" });
  expect(
    permissionRequest("block browsing and change the rules"),
  ).toMatchObject({ action: "review" });
  expect(permissionRequest("block routines")).toMatchObject({
    action: "block",
    tool: "routine",
  });
  expect(
    permissionRequest("disable memory notes in this workspace"),
  ).toMatchObject({
    action: "block",
    tool: "relay_note",
  });
  expect(permissionRequest("deny team runs")).toMatchObject({
    action: "block",
    tool: "team",
  });
  expect(permissionRequest("block app launches")).toMatchObject({
    action: "block",
    tool: "launch",
  });
  expect(monitorRequest("show my running missions")).toBe(true);
  expect(monitorRequest("Explain how to monitor missions")).toBe(false);
});
it("selects available conversational models without replacing an unavailable explicit choice", () => {
  const model: Candidate = {
    id: "custom",
    provider: "Local",
    role: "light",
    label: "Local",
    capabilities: ["text"],
  };
  const hydrogen = {
    ...model,
    id: "discovered",
    provider: "Antigravity",
    label: "Gemini Hydrogen (High)",
  };
  expect(personalReasoning.select([model, hydrogen])).toBe(hydrogen);
  expect(personalReasoning.select([model, hydrogen], model)).toBe(model);
  expect(personalReasoning.select([hydrogen], model)).toBeUndefined();
});
