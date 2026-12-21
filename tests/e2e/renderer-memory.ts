import type { Page } from "@playwright/test";
import { z } from "zod";

const memoryEvent = z.object({
  pid: z.number().int().positive(),
  args: z.object({
    dumps: z.object({
      process_totals: z.object({
        private_footprint_bytes: z.string().regex(/^[\da-f]{1,16}$/i),
      }),
    }),
  }),
});

export function footprintBytes(event: unknown, pid: number) {
  const parsed = memoryEvent.safeParse(event);
  if (!parsed.success || parsed.data.pid !== pid) return;
  const field = parsed.data.args.dumps.process_totals.private_footprint_bytes;
  const bytes = Number.parseInt(field, 16);
  if (Number.isSafeInteger(bytes) && bytes > 0) return bytes;
}

// Keep each sample in a separate trace so CPU measurements exclude tracing.
export async function privateFootprintKiB(page: Page, pid: number) {
  const session = await page.context().newCDPSession(page);
  let bytes: number | undefined;
  session.on("Tracing.dataCollected", ({ value }) => {
    for (const event of value) {
      if (event.cat === "disabled-by-default-memory-infra")
        bytes = footprintBytes(event, pid) ?? bytes;
    }
  });
  try {
    const complete = new Promise<void>((resolve) =>
      session.once("Tracing.tracingComplete", () => resolve()),
    );
    await session.send("Tracing.start", {
      traceConfig: {
        includedCategories: ["disabled-by-default-memory-infra"],
        excludedCategories: ["*"],
        traceBufferSizeInKb: 4096,
      },
      transferMode: "ReportEvents",
    });
    const { success } = await session.send("Tracing.requestMemoryDump", {
      levelOfDetail: "light",
    });
    await session.send("Tracing.end");
    await complete;
    if (!success || bytes === undefined)
      throw Error(
        "Chromium did not report the Ember renderer's private footprint.",
      );
    return bytes / 1024;
  } finally {
    await session.detach();
  }
}
