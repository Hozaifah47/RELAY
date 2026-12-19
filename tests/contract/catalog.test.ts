import { it, expect } from "vitest";
import { spaceAdapter } from "../../src/core/adapters/model";
import { spaces } from "../../src/shared/gateway";

it.each(["chat", "translate"] as const)(
  "checks the public %s catalog without inference",
  async (provider) => {
    const c = spaces[provider];
    const adapter = spaceAdapter(provider, (url, init) => {
      expect(init.method).toBe("GET");
      expect(init.headers).toBeUndefined();
      expect(init.body).toBeUndefined();
      expect(init.redirect).toBe("error");
      expect(init.credentials).toBe("omit");
      expect([
        "https://huggingface.co/api/spaces/" + c.space,
        c.host + "/gradio_api/info",
      ]).toContain(url);
      return fetch(url, init);
    });
    const result = await adapter.discover(AbortSignal.timeout(18000));
    expect(result.id).toBe(c.id);
    console.log(result);
  },
  20000,
);
