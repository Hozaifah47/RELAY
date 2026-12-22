import { defineConfig } from "electron-vite";
const license = { fileName: "dependencies.md" };
export default defineConfig(({ mode }) => {
  const define = {
    __RELAY_ACCEPTANCE__: JSON.stringify(mode === "acceptance"),
  };
  const target = (part: string) =>
    mode === "acceptance" ? { outDir: ".cache/acceptance/" + part } : {};
  return {
    main: {
      define,
      build: {
        ...target("main"),
        license,
        externalizeDeps: false,
        rollupOptions: {
          input: {
            index: "src/main/index.ts",
            worker: "src/core/worker.ts",
            behavior: "src/core/behavior.ts",
          },
        },
      },
    },
    preload: {
      define,
      build: { ...target("preload"), externalizeDeps: false, license },
    },
    renderer: {
      define,
      server: { host: "127.0.0.1" },
      build: { ...target("renderer"), license },
    },
  };
});
