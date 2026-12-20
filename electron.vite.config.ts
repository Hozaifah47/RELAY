import { defineConfig } from "electron-vite";
const license = { fileName: "dependencies.md" };
export default defineConfig({
  main: {
    build: {
      license,
      externalizeDeps: false,
      rollupOptions: {
        input: { index: "src/main/index.ts", worker: "src/core/worker.ts" },
      },
    },
  },
  preload: { build: { externalizeDeps: false, license } },
  renderer: { server: { host: "127.0.0.1" }, build: { license } },
});
